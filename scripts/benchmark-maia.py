import chess, chess.pgn, io, onnx, onnxruntime as ort, numpy as np, zstandard, json, random, re, time
from collections import Counter
import os, pathlib, subprocess, tempfile, hashlib, urllib.request

rng = random.Random(75)


def pieces(board):
    t = np.zeros((64, 12), np.float32)
    for square, p in board.piece_map().items():
        t[square, "PNBRQKpnbrqk".index(p.symbol())] = 1
    return t


def idx(m):
    return (
        m.from_square * 64 + m.to_square
        if not m.promotion
        else 4096
        + ((m.from_square % 8) * 8 + m.to_square % 8) * 4
        + "qrbn".index(m.uci()[-1])
    )


def sample():
    rows = []
    cnt = Counter()
    seen = set()
    for raw in data:
        speed = raw.split(" ")[1]
        if (
            speed not in ["Rapid", "Blitz"]
            or 'Termination "Normal"' not in raw
            or 'Title "BOT"' in raw
        ):
            continue
        elo = re.findall(r'(?:White|Black)Elo "(\d+)"', raw)
        if len(elo) != 2:
            continue
        elo = list(map(int, elo))
        if all(cnt[speed, min(4, max(0, (e - 1000) // 300))] >= 350 for e in elo):
            continue
        game = chess.pgn.read_game(io.StringIO('[Event "' + raw))
        moves = list(game.mainline_moves())
        if game.errors or len(moves) < 22:
            continue
        ply = rng.randrange(16, min(80, len(moves)))
        a, b = elo[:: 1 if ply % 2 == 0 else -1]
        group = speed, min(4, max(0, (a - 1000) // 300))
        if cnt[group] >= 350:
            continue
        board = chess.Board()
        hist = []
        for j, m in enumerate(moves[:ply]):
            board.push(m)
            if j >= ply - 8:
                hist.append(pieces(board if board.turn else board.mirror()))
        target = moves[ply]
        if not board.turn:
            board = board.mirror()
            target = chess.Move(
                target.from_square ^ 56, target.to_square ^ 56, target.promotion
            )
        key = board.fen().split()[0]
        legal = list(board.legal_moves)
        if len(legal) < 2 or key in seen:
            continue
        seen.add(key)
        cnt[group] += 1
        t = np.zeros((18, 64), np.float32)
        t[:12] = hist[-1].T
        t[12] = 1
        for i, s in enumerate("KQkq"):
            if s in board.castling_xfen():
                t[i + 13] = 1
        if board.has_legal_en_passant():
            t[17, board.ep_square] = 1
        rows.append(
            (
                group,
                a,
                b,
                t.reshape(18, 8, 8),
                np.concatenate(hist, 1),
                [ids[m.uci()] for m in legal],
                [idx(m) for m in legal],
                legal.index(target),
            )
        )
        if len(rows) == 3500:
            break
    print(cnt, flush=True)
    return rows


def convert(src, dest):
    m = onnx.load(src)
    tile = next(n for n in m.graph.node if n.op_type == "Tile")
    m.graph.input[0].type.tensor_type.shape.dim[2].dim_value = 96
    for v in m.graph.value_info:
        if v.name in ("tokens_cast_to_/Expand", "/Expand_output_0"):
            v.type.tensor_type.shape.dim[2].dim_value = 96
    tile.op_type = "Identity"
    del tile.input[1:]
    onnx.checker.check_model(m)
    onnx.save(m, dest)


def run(rows, src, mode):
    opts = ort.SessionOptions()
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
    opts.intra_op_num_threads = 4
    opts.log_severity_level = 3
    session = ort.InferenceSession(str(src), opts, providers=["CPUExecutionProvider"])
    print(src, mode, [(i.name, i.shape) for i in session.get_inputs()], flush=True)
    scores = []
    start = time.time()
    size = 1 if session.get_inputs()[0].shape[0] == 1 else 32
    for offset in range(0, len(rows), size):
        batch = rows[offset : offset + size]
        if mode == "m2":
            cat = lambda j: np.array(
                [min(10, max(0, r[j] // 100 - 10)) for r in batch], np.int64
            )
            x = dict(
                boards=np.stack([r[3] for r in batch]),
                elos_self=cat(1),
                elos_oppo=cat(2),
            )
        else:
            x = dict(
                tokens=np.stack(
                    [
                        r[4] if mode == "history" else np.tile(r[4][:, -12:], (1, 8))
                        for r in batch
                    ]
                ),
                elo_self=np.array([r[1] for r in batch], np.float32),
                elo_oppo=np.array([r[2] for r in batch], np.float32),
            )
        out = session.run(["logits_maia" if mode == "m2" else "logits_move"], x)[0]
        for r, y in zip(batch, out):
            logits = y[r[5 if mode == "m2" else 6]].astype(float)
            assert np.isfinite(logits).all()
            probs = np.exp(logits - logits.max())
            probs /= probs.sum()
            scores.append(
                [
                    int(probs.argmax() == r[7]),
                    -np.log(probs[r[7]]),
                    int(r[7] in probs.argsort()[-3:]),
                ]
            )
    scores = np.array(scores)
    print(mode, len(scores), time.time() - start, scores.mean(0), flush=True)
    for g in sorted(set(r[0] for r in rows)):
        a = scores[[r[0] == g for r in rows]]
        print(g, len(a), a.mean(0).round(4), flush=True)
    np.save(base / (src.stem + mode + ".npy"), scores)


def download(name, url, sha, size=None):
    path = base / name
    if not path.exists():
        request = urllib.request.Request(
            url, headers={"Range": f"bytes=0-{size-1}"} if size else {}
        )
        with urllib.request.urlopen(request) as response:
            path.write_bytes(response.read(size or 60000000))
    if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
        raise ValueError(f"Unexpected content for {name}")
    return path


if __name__ == "__main__":
    import sys

    base = pathlib.Path(tempfile.mkdtemp(prefix="yourline-benchmark-"))
    print("Working directory", base)
    outputs = []
    for size, sha in [
        ("5m", "ca22fc3031975932e693f9758149302efc177749165443ed52de828add8864fa"),
        ("23m", "c093e4c54ead1ca51a4a52135c0f21f64b8639a0469d128fea0d0cdeb6fac1c7"),
    ]:
        name = f"maia3-{size}.fp16.onnx"
        src = download(
            name, "https://huggingface.co/bqrio/maia3-onnx/resolve/main/" + name, sha
        )
        out = base / f"maia3-{size}.history.onnx"
        convert(src, out)
        outputs.append(out)
        if size == "5m":
            if (
                not out.read_bytes()
                == pathlib.Path(
                    "public/maia2/models/maia3-5m-4caa48ca.onnx"
                ).read_bytes()
            ):
                raise ValueError("Rebuilt model differs")
            if "--verify-model" in sys.argv:
                sys.exit(0)
    archive = download(
        "games.zst",
        "https://database.lichess.org/standard/lichess_db_standard_rated_2025-11.pgn.zst",
        "33ccd3951bcd222100728e8dcd40511eeeebc1777618d7fbdcf65950dfff6974",
        15000000,
    )
    data = (
        zstandard.ZstdDecompressor()
        .stream_reader(archive.open("rb"))
        .read()
        .decode(errors="ignore")
        .split('[Event "')[1:-1]
    )
    ids = {
        m: i
        for i, m in enumerate(
            json.loads(
                subprocess.check_output(
                    [
                        "node",
                        "-e",
                        "console.log(JSON.stringify(require('./lib/maia2/maia2-move-space.ts').MAIA2_MOVE_SPACE))",
                    ]
                )
            )
        )
    }
    rng.shuffle(data)
    rows = sample()
    run(rows, pathlib.Path("public/maia2/models/maia2_rapid_policy_value.onnx"), "m2")
    for out in outputs:
        run(rows, out, "history")
        run(rows, out, "single")

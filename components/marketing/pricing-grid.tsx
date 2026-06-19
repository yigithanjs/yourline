import Link from "next/link";

type PricingGridProps = {
  freeCtaHref: string;
  signUpHref: string;
};

const plans = [
  {
    name: "Free",
    price: "$0",
    cadence: "to test the method",
    tone:
      "border-[#28d883]/26 bg-[linear-gradient(145deg,rgba(23,82,57,0.78),rgba(8,35,29,0.94)_58%,rgba(7,18,18,0.98))]",
    bullets: [
      "Five positions that prove the loop fast.",
      "Two full Mastery Path units after signup.",
      "Enough product to know if this is your thing.",
    ],
    ctaLabel: "Try the product",
    emphasis: null,
  },
  {
    name: "Monthly",
    price: "$6",
    cadence: "per month",
    tone:
      "border-[#16cfa4]/38 bg-[linear-gradient(135deg,rgba(50,213,99,0.86),rgba(18,194,142,0.78)_38%,rgba(34,179,211,0.7)_72%,rgba(6,58,50,0.96))] shadow-[0_22px_70px_rgba(14,207,164,0.18)]",
    bullets: [
      "Access to full path",
      "Access to review lab",
      "Create mini-lessons from your own games",
    ],
    ctaLabel: "Choose monthly",
    emphasis: "Most practical",
  },
  {
    name: "Yearly",
    price: "$50",
    cadence: "per year",
    tone:
      "border-[#46c7de]/34 bg-[linear-gradient(145deg,rgba(15,101,99,0.88),rgba(22,108,126,0.84)_46%,rgba(10,38,50,0.96))]",
    bullets: [
      "Everything in Monthly",
      "Save about $22 compared to Monthly",
    ],
    ctaLabel: "Choose yearly",
    emphasis: "Best value",
  },
] as const;

export function PricingGrid({ freeCtaHref, signUpHref }: PricingGridProps) {
  return (
    <div className="mt-10 grid gap-5 lg:grid-cols-3">
      {plans.map((plan) => {
        const href = plan.name === "Free" ? freeCtaHref : signUpHref;
        return (
          <article
            key={plan.name}
            className={`flex min-h-[380px] flex-col rounded-[28px] border p-6 ${plan.tone}`}
          >
            {plan.emphasis ? (
              <span className="inline-flex w-fit rounded-full border border-white/18 bg-white/[0.12] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-white">
                {plan.emphasis}
              </span>
            ) : null}
            <h3 className="mt-4 text-2xl font-semibold text-white">{plan.name}</h3>
            <p className="mt-2 text-sm text-white/68">{plan.cadence}</p>
            <div className="mt-6 flex items-end gap-2">
              <span className="text-4xl font-semibold leading-none text-white">{plan.price}</span>
              {plan.name !== "Free" ? (
                <span className="pb-1 text-xs uppercase tracking-[0.12em] text-white/48">
                  {plan.cadence}
                </span>
              ) : null}
            </div>
            <ul className="mt-6 space-y-3 text-sm leading-6 text-white/78">
              {plan.bullets.map((bullet, index) => (
                <li key={bullet} className="flex gap-3">
                  <span className="mt-1 inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/14 bg-white/[0.09] text-[10px] text-[#bff8e8]">
                    {index + 1}
                  </span>
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
            <div className={plan.name === "Free" ? "mt-auto" : "mt-auto pt-4"}>
              <Link
                href={href}
                className="inline-flex w-full items-center justify-center rounded-full border border-white/18 bg-white/[0.13] px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/[0.2]"
              >
                {plan.ctaLabel}
              </Link>
            </div>
          </article>
        );
      })}
    </div>
  );
}

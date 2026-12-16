"use client";

import { useState } from "react";
import { useTransactionResult } from "@/components/TransactionResultDialog";
import { StepIndicator, GRANT_STEP_LABELS } from "@/components/AgentDelegationPanel";
import { Button } from "@/components/ui/button";

/**
 * A dedicated, wallet-free surface for checking TransactionResultDialog's
 * layout directly, instead of running a real transaction every time to
 * confirm it — requested after the dialog's overflow bug took several
 * rounds to actually pin down. Not linked from anywhere in the real
 * product; reached by URL only.
 */
export default function DialogPreviewPage() {
  const { showResult } = useTransactionResult();
  const [grantStep, setGrantStep] = useState(1);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-6 py-10">
      <h1 className="font-display text-2xl uppercase tracking-wide">Dialog preview (dev only)</h1>
      <p className="font-body text-sm text-muted-foreground">
        Triggers TransactionResultDialog with realistic, worst-case sample
        data — no wallet, no real transaction needed.
      </p>

      <Button
        onClick={() =>
          showResult({
            success: true,
            title: "Repay/withdraw confirmed on-chain",
            description: "Repaid 10 USDC, withdrew 0.05 BTC",
            hash: "63bd74e8ca6c750fc8ab05e2fc03a1fa62d952b94ed4f6c70dee81a3dfc03281",
          })
        }
      >
        Repay/withdraw success (long title + description)
      </Button>

      <Button
        onClick={() =>
          showResult({
            success: true,
            title: "Borrow confirmed on-chain",
            description: "Borrowed 100 USDC against 0.5 BTC.",
            hash: "5cd30abe2c11fc8c10a0ba23e3574e9d0c306da417406b040796ad48d84f8b5d",
          })
        }
      >
        Borrow success
      </Button>

      <Button
        variant="destructive"
        onClick={() =>
          showResult({
            success: false,
            title: "Grant failed",
            description:
              "Transaction simulation failed: a much longer error message than usual, to check how failure descriptions wrap when they run several lines.",
          })
        }
      >
        Failure (long description, no hash)
      </Button>

      <h2 className="font-display text-xl uppercase tracking-wide">Agent grant step indicator</h2>
      <Button onClick={() => setGrantStep((s) => (s % 4) + 1)}>
        Advance step ({grantStep}/4)
      </Button>
      <StepIndicator steps={GRANT_STEP_LABELS} current={grantStep} />
    </div>
  );
}

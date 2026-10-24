import { CHANNEL_REGISTRY, type RevenueGroupId } from "@/features/telecom/lib/channel-registry";
import type { CanalKey } from "@/features/telecom/types";

const REVENUE_GROUP_CONFIG: ReadonlyArray<{
  id: RevenueGroupId;
  label: string;
  color: string;
}> = [
  { id: "bill_payment", label: "Bill Payment", color: "#89b4fa" },
  { id: "recharge", label: "Recharge", color: "#a6e3a1" },
  { id: "voucher_for_payment", label: "Voucher For Payment", color: "#94e2d5" },
  { id: "credit_transfer", label: "Credit Transfer", color: "#fab387" },
  {
    id: "voucher_convergent",
    label: "Voucher Convergent Management",
    color: "#cba6f7",
  },
];

export const REVENUE_GROUPS: Record<string, { keys: CanalKey[]; color: string }> =
  Object.fromEntries(
    REVENUE_GROUP_CONFIG.map(({ id, label, color }) => [
      label,
      {
        keys: CHANNEL_REGISTRY.filter((channel) => channel.groupId === id).map(
          (channel) => channel.key,
        ),
        color,
      },
    ]),
  );

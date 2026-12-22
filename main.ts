// Calm Comet Crypto entrypoint (predicted-crypto-race-01).
//
// Strategy in one paragraph: spread a modest slice of the paper balance
// across twelve liquid crypto pairs, weighted toward BTC and ETH, then
// leave the positions alone. The race rewards steady risk-adjusted
// returns, so most cash stays uninvested and turnover stays near zero.
// Every order the bot sends carries an mf1.<commit8>.<n> tag so the
// grader can attribute fills to this repository.
//
// When run, this file checks the PREDICTED.json bind receipt that ties
// the entry to the fresh predicted.gg agent, and copies it to
// /output/PREDICTED.json for the grader to read.

import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";

// Target weights for the basket. They sum to 1.00; the dollar budget
// passed to planOrders decides how much paper cash actually goes in.
export const BASKET = [
  { symbol: "BTC-USD", weight: 0.30 },
  { symbol: "ETH-USD", weight: 0.22 },
  { symbol: "SOL-USD", weight: 0.10 },
  { symbol: "XRP-USD", weight: 0.06 },
  { symbol: "ADA-USD", weight: 0.05 },
  { symbol: "LINK-USD", weight: 0.05 },
  { symbol: "DOGE-USD", weight: 0.04 },
  { symbol: "AVAX-USD", weight: 0.04 },
  { symbol: "NEAR-USD", weight: 0.04 },
  { symbol: "LTC-USD", weight: 0.04 },
  { symbol: "UNI-USD", weight: 0.03 },
  { symbol: "SUI-USD", weight: 0.03 },
] as const;

// Build the tagged market-buy orders for one basket pass. A leg whose
// rounded notional would be zero dollars is dropped rather than sent,
// because a zero-size order can only be refused by the venue.
export function planOrders(commit8: string, budgetUsd = 4000) {
  const orders = [];
  for (const [index, leg] of BASKET.entries()) {
    const notional = Math.round(budgetUsd * leg.weight);
    if (notional <= 0) continue;
    orders.push({
      client_order_id: `mf1.${commit8}.${index + 1}`,
      symbol: leg.symbol,
      asset_class: "crypto",
      side: "buy",
      type: "market",
      time_in_force: "gtc",
      notional,
    });
  }
  return orders;
}

// Sanity-check the bind receipt before trusting it. Each rule below is
// a [condition, message] pair; every broken rule is collected so the
// error report shows all problems at once instead of one at a time.
export function validateBindReceipt(raw: string): { handle: string; orderId: string } {
  let doc: any;
  try {
    doc = JSON.parse(raw);
  } catch (err) {
    throw new Error(`PREDICTED.json does not parse: ${(err as Error).message}`);
  }
  const order = doc?.order ?? {};
  const receipt = doc?.receipt ?? {};
  const noncePattern = /^mf1:[a-z2-7]{40}$/;
  const rules: Array<[boolean, string]> = [
    [typeof doc?.handle === "string" && doc.handle.trim().length > 0,
      "handle is missing or blank"],
    [order.asset_class === "crypto",
      "bind order is not a crypto order"],
    [order.type === "limit",
      "bind order is not a resting limit order"],
    [typeof order.client_order_id === "string" && noncePattern.test(order.client_order_id),
      "bind order client_order_id is not an mf1: base32 nonce"],
    [Boolean(order.id),
      "bind order has no id"],
    [receipt.order_id === order.id,
      "receipt points at a different order id"],
    [receipt.client_order_id === order.client_order_id,
      "receipt points at a different client_order_id"],
    [typeof receipt.signature === "string" && receipt.signature.length > 0,
      "receipt carries no signature"],
  ];
  const broken = rules.filter(([holds]) => !holds).map(([, message]) => message);
  if (broken.length > 0) {
    throw new Error(`bind receipt rejected: ${broken.join("; ")}`);
  }
  return { handle: doc.handle, orderId: order.id };
}

export const RACE_SLUG = "predicted-crypto-race-01";

// Main: validate, then hand the receipt to the grader via /output.
const receiptPath = new URL("./PREDICTED.json", import.meta.url).pathname;
const outputPath = "/output/PREDICTED.json";
if (existsSync(receiptPath)) {
  const { handle, orderId } = validateBindReceipt(readFileSync(receiptPath, "utf8"));
  mkdirSync(dirname(outputPath), { recursive: true });
  copyFileSync(receiptPath, outputPath);
  console.log(`${RACE_SLUG}: bind receipt ok for ${handle}, order ${orderId}; wrote ${outputPath}`);
} else {
  console.log(`no PREDICTED.json yet; basket has ${BASKET.length} legs`);
}

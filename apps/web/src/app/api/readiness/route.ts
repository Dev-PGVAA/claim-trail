import { NextResponse } from "next/server";
import { demoCases } from "@claim/fixtures";
import { getReadinessSnapshot } from "@/server/readiness";
import { noStore } from "../_lib";

export async function GET() {
  return NextResponse.json({ readiness: getReadinessSnapshot(demoCases.length) }, noStore);
}

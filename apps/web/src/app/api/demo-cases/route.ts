import { NextResponse } from "next/server";
import { allDemoCases } from "@claim/fixtures";
import { noStore } from "../_lib";

export async function GET() {
  return NextResponse.json({ schemaVersion: "2.0.0", cases: allDemoCases.map(({ source_text, fragment, ...item }) => item) }, noStore);
}

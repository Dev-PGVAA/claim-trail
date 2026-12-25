import { NextResponse } from "next/server";
import { demoCases } from "@claim/fixtures";
import { noStore } from "../_lib";

export async function GET() { return NextResponse.json({ schemaVersion: "1.0.0", cases: demoCases.map(({ source_text, fragment, ...item }) => item) }, noStore); }

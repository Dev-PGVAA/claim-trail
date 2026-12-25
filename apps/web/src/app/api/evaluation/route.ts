import { NextResponse } from "next/server";
import { evaluateBenchmark } from "@claim/evaluation";
import { getRepository } from "@/server/repository";
import { noStore } from "../_lib";

export async function GET() {
  const analyses = await getRepository().list().catch(() => []);
  return NextResponse.json(evaluateBenchmark(analyses), noStore);
}

import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      message: "Set NEXT_PUBLIC_WORKER_URL to your deployed worker URL.",
    },
    { status: 501 },
  );
}

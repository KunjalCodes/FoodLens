import { NextResponse } from "next/server";

export function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
  };
}

export function corsResponse(data: any, status = 200) {
  return NextResponse.json(data, { status, headers: corsHeaders() });
}

export function corsError(message: string, status = 500) {
  return NextResponse.json({ error: message }, { status, headers: corsHeaders() });
}

export function corsOptions() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}
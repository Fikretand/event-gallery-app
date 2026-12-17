import { NextResponse } from "next/server";

import { getMediaById, recordEventActivity, toggleMediaHidden } from "@/lib/events";
import { isGalleryClosed } from "@/lib/plan-rules";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase is not configured." }, { status: 500 });
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { id } = await params;
    const media = await getMediaById(id);
    if (!media) {
      return NextResponse.json({ error: "Media not found." }, { status: 404 });
    }

    if (media.event.owner_user_id !== user.id) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    // A closed gallery is read-only for its owner (plan-rules.ts).
    if (isGalleryClosed(media.event)) {
      return NextResponse.json({ error: "This gallery is closed.", code: "EVENT_CLOSED" }, { status: 409 });
    }

    const payload = await request.json();
    const hidden = Boolean(payload.hidden);
    await toggleMediaHidden(id, hidden);
    await recordEventActivity({
      eventId: media.event.id,
      actorUserId: user.id,
      mediaFileId: media.id,
      action: hidden ? "media_hidden" : "media_unhidden",
      metadata: {
        filename: media.original_filename,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update media visibility." },
      { status: 400 },
    );
  }
}

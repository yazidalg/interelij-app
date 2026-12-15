import { requireSession } from "@/lib/server/auth";
import { HouseError, saveHouse } from "@/lib/server/houses";
import { HOUSE_LINKS, isHouseId } from "@/lib/house";
import { StageError } from "@/lib/server/stages";

/** A steward of the house saves its public profile: name, address, description, contacts, cover photo (multipart). */
export async function POST(request: Request, ctx: RouteContext<"/api/houses/[id]">) {
  const { id } = await ctx.params;
  if (!isHouseId(id)) return Response.json({ error: "House of worship not found" }, { status: 404 });
  const form = await request.formData().catch(() => null);
  const photo = form?.get("photo");
  try {
    const steward = requireSession(request);
    const profile = await saveHouse({
      id,
      steward,
      fields: { name: form?.get("name"), address: form?.get("address"), about: form?.get("about") },
      links: Object.fromEntries(HOUSE_LINKS.map((k) => [k, form?.get(k)])),
      photo: photo instanceof File && photo.size > 0 ? photo : null,
      removePhoto: form?.get("removePhoto") === "1",
    });
    return Response.json({ profile });
  } catch (e) {
    if (e instanceof HouseError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof RangeError) return Response.json({ error: e.message }, { status: 400 });
    if (e instanceof StageError) return Response.json({ error: e.message }, { status: e.status });
    console.error("house profile save failed", e);
    return Response.json({ error: "Could not save the profile. Try again." }, { status: 500 });
  }
}

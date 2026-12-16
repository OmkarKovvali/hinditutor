export interface RequestLike {
  url?: string;
  headers: Record<string, string | string[] | undefined>;
}

export interface SessionAccessMode {
  isGuest: boolean;
  userLogin?: string;
}

const DEFAULT_OWNER_PREFIX = "okovvali5@";

function readHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const val = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(val)) return val[0]?.trim() || undefined;
  return typeof val === "string" ? val.trim() || undefined : undefined;
}

export function resolveSessionMode(
  req: RequestLike,
  ownerLogin = process.env.VAANI_OWNER_LOGIN?.trim() || DEFAULT_OWNER_PREFIX
): SessionAccessMode {
  const userLogin = readHeader(req.headers, "tailscale-user-login");
  const parsedUrl = new URL(req.url || "/", "http://localhost");
  const guestParam = parsedUrl.searchParams.get("guest");
  if (guestParam === "1" || guestParam === "true") {
    return { isGuest: true, userLogin };
  }

  // Local dev / direct localhost requests without Tailscale proxy headers stay Owner mode.
  if (!userLogin) {
    return { isGuest: false, userLogin: undefined };
  }

  const normalizedUser = userLogin.toLowerCase();
  const normalizedOwner = ownerLogin.toLowerCase();
  const isOwner = normalizedOwner.endsWith("@")
    ? normalizedUser.startsWith(normalizedOwner)
    : normalizedUser === normalizedOwner;

  return { isGuest: !isOwner, userLogin };
}

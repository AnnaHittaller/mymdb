import type { H3Event } from "h3";
import { getRequestURL } from "h3";
import { publicAppOriginForRequest } from "../../utils/publicAppOrigin";

export function publicAppOrigin(event: H3Event): string {
	return publicAppOriginForRequest(getRequestURL(event).origin, process.env.URL);
}

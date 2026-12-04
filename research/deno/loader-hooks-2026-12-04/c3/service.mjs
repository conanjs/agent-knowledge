import { getUser } from "./db.mjs";
export const userName = (id) => getUser(id).name;

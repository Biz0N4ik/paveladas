import { randomBytes } from "node:crypto";
/** 128 случайных бит: такой адрес не подобрать. */
export const newKey = () => randomBytes(16).toString("base64url");

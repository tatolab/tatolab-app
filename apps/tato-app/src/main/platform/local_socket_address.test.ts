import { expect, test } from "vitest";
import { localSocketAddressFor } from "./local_socket_address.js";

test("macOS and Linux listen on a socket file in the temporary folder", () => {
  expect(localSocketAddressFor("darwin", "/var/folders/ab/T", "tatolab-ls-7-1")).toBe("/var/folders/ab/T/tatolab-ls-7-1.sock");
  expect(localSocketAddressFor("linux", "/tmp", "tatolab-ls-7-1")).toBe("/tmp/tatolab-ls-7-1.sock");
});

test("Windows listens on a named pipe, which has no folder", () => {
  expect(localSocketAddressFor("win32", String.raw`C:\Users\ada\AppData\Local\Temp`, "tatolab-ls-7-1")).toBe(String.raw`\\.\pipe\tatolab-ls-7-1`);
});

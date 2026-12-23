// Danh sách tệp ngoại tuyến phải khớp với app/ hiện tại, nếu không người dùng sẽ kẹt ở bản cũ.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "../tools/sw.mjs";
test("app/sw.js khớp với các tệp trong app/ (chưa khớp thì chạy npm run sw)", () => assert.equal(readFileSync(new URL("../app/sw.js", import.meta.url), "utf8"), build()));

import {Nesting} from "../../src/rules/nesting";
import {testRule} from "./_utils";

const tests = [
  {abap: "IF a = b. IF a = b. IF a = b. IF a = b. IF a = b. IF a = b. IF a = b. IF a = b.", cnt: 1},
  {abap: "WRITE: / 'abc'.", cnt: 0},
  // every loop kind opens a level, and its end closes only that level
  {abap: "LOOP AT SCREEN. ENDLOOP. IF a = b. IF a = b. IF a = b. IF a = b. IF a = b. IF a = b.", cnt: 1},
  {abap: "LOOP. ENDLOOP. IF a = b. IF a = b. IF a = b. IF a = b. IF a = b. IF a = b.", cnt: 1},
  {abap: "LOOP AT SCREEN. IF a = b. IF a = b. IF a = b. IF a = b. IF a = b.", cnt: 1},
  {abap: "LOOP. IF a = b. IF a = b. IF a = b. IF a = b. IF a = b.", cnt: 1},
  {abap: "WITH +tmp AS ( SELECT mandt FROM t000 ) SELECT * FROM +tmp INTO @DATA(row). IF a = b. IF a = b. IF a = b. IF a = b. IF a = b.", cnt: 1},
  {abap: "PROVIDE FIELDS * FROM itab INTO wa VALID flag BOUNDS lower AND upper BETWEEN 1 AND 9. IF a = b. IF a = b. IF a = b. IF a = b. IF a = b.", cnt: 1},
  {abap: "LOOP AT SCREEN. IF a = b. IF a = b. IF a = b. IF a = b.", cnt: 0},
  {abap: "LOOP AT SCREEN. ENDLOOP. LOOP. ENDLOOP. DO. ENDDO. WHILE a = b. ENDWHILE. LOOP AT SCREEN. ENDLOOP. DO. ENDDO.", cnt: 0},
];

testRule(tests, Nesting);
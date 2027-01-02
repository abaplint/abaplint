import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, host variables and names in parentheses in SQL", () => {

  const positions = [
    "WITH +a AS ( SELECT mandt FROM t000 WHERE mandt = @$NAME ) SELECT * FROM +a INTO TABLE @tab.",
    "WITH +a AS ( SELECT mandt FROM t000 WHERE ($NAME) ) SELECT * FROM +a INTO TABLE @tab.",
    "WITH +a AS ( SELECT mandt FROM t000 WHERE mandt IN ( SELECT mandt FROM t000 WHERE mandt = @$NAME ) ) SELECT * FROM +a INTO TABLE @tab.",
    "WITH +a AS ( SELECT mandt FROM t000 WHERE mandt = 'A' ) SELECT * FROM +a WHERE mandt = @$NAME INTO TABLE @tab.",
    "SELECT mandt FROM t000 UNION SELECT mandt FROM t000 WHERE mandt = @$NAME INTO TABLE @tab.",
    "SELECT mandt FROM t000 UNION SELECT @$NAME AS mandt FROM t000 INTO TABLE @tab.",
    "SELECT @$NAME AS mandt FROM t000 INTO TABLE @tab.",
    "SELECT CASE WHEN mandt = @$NAME THEN 'A' END AS mandt FROM t000 INTO TABLE @tab.",
    "SELECT ($NAME) FROM t000 INTO TABLE @tab.",
    "SELECT ($NAME) FROM t000 INTO @DATA(row). ENDSELECT.",
    "SELECT mandt FROM t000 GROUP BY ($NAME) INTO TABLE @tab.",
    "SELECT * FROM t000 CONNECTION ($NAME) INTO TABLE tab.",
  ];

  for (const position of positions) {
    const run = (name: string) => runProgram(`
TYPES: BEGIN OF ty_row,
         mandt TYPE c LENGTH 3,
       END OF ty_row.
DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA name TYPE c LENGTH 3.
${position.replace("$NAME", name)}`).map(i => i.getMessage());

    it("fine: " + position, () => {
      expect(run("name")).to.deep.equal([]);
    });

    it("unknown, reported once: " + position, () => {
      expect(run("nope")).to.deep.equal([`"nope" not found, findTop`]);
    });
  }

});

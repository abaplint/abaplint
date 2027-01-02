import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

function run(statement: string): string[] {
  const abap = `
TYPES: BEGIN OF ty_row,
         field TYPE c LENGTH 1,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA tab TYPE ty_tab.
DATA row TYPE ty_row.
DATA name TYPE string.
DATA int TYPE i.
DATA ref TYPE REF TO ty_row.
FIELD-SYMBOLS <any> TYPE any.
${statement}`;
  return runProgram(abap).map(i => i.getMessage());
}

describe("syntax.ts, names in parentheses", () => {

  const positions = [
    "PERFORM ($NAME) IN PROGRAM zprog.",
    "PERFORM ('FOO') IN PROGRAM ($NAME).",
    "IMPORT ($NAME) FROM MEMORY ID 'X'.",
    "EXPORT ($NAME) TO MEMORY ID 'X'.",
    "ASSIGN row-($NAME) TO <any>.",
    "ASSIGN row TO <any> CASTING TYPE ($NAME).",
    "ASSIGN row TO <any> CASTING LIKE ($NAME).",
    "WRITE row-($NAME).",
    "row-($NAME) = 'A'.",
    "tab[ 1 ]-($NAME) = 'A'.",
    "ref->($NAME) = 'A'.",
    "row = tab[ ($NAME) = 'A' ].",
    "row = tab[ field = 'A' ($NAME) = 'A' ].",
    "tab[ ($NAME) = 'A' ]-field = 'B'.",
    "WRITE tab[ ($NAME) = 'A' ]-field.",
    "WRITE / tab[ field = tab[ ($NAME) = 'A' ]-field ]-field.",
    "ASSIGN tab[ ($NAME) = 'A' ] TO <any>.",
    "ASSIGN tab[ ($NAME) = 'A' ]-field TO <any>.",
    "int = lines( VALUE ty_tab( ( tab[ ($NAME) = 'A' ] ) ) ).",
    "IF line_exists( tab[ ($NAME) = 'A' ] ). ENDIF.",
    "INSERT t000 FROM @( tab[ ($NAME) = 'A' ] ).",
    "MODIFY t000 FROM @( tab[ ($NAME) = 'A' ] ).",
    "UPDATE t000 FROM @( tab[ ($NAME) = 'A' ] ).",
    "DELETE t000 FROM @( tab[ ($NAME) = 'A' ] ).",
    "UPDATE t000 SET mandt = @( tab[ ($NAME) = 'A' ]-field ).",
    "DELETE FROM t000 WHERE mandt = @( tab[ ($NAME) = 'A' ]-field ).",
    "CALL TRANSFORMATION id SOURCE data = tab[ ($NAME) = 'A' ] RESULT XML name.",
    "ASSIGN LOCAL COPY OF tab[ ($NAME) = 'A' ] TO <any>.",
    "SELECT * FROM t000 WHERE mandt = @( tab[ ($NAME) = 'A' ]-field ) INTO TABLE @DATA(res).",
    "READ TABLE tab INTO row WITH KEY field = tab[ ($NAME) = 'A' ]-field.",
    "WRITE tab[ field = row-($NAME) ]-field.",
    "ASSIGN tab[ field = row-($NAME) ] TO <any>.",
  ];
  for (const position of positions) {
    const fine = position.replace("$NAME", "name");
    it("fine: " + fine, () => {
      expect(run(fine)).to.deep.equal([]);
    });

    const unknown = position.replace("$NAME", "nope");
    it("unknown, reported once: " + unknown, () => {
      expect(run(unknown)).to.deep.equal([`"nope" not found, findTop`]);
    });
  }

  it("fine: the type of a dynamic component is not the type of the structure", () => {
    expect(run("int = row-(name) + 1.")).to.deep.equal([]);
    expect(run("int = row-('FIELD') + 1.")).to.deep.equal([]);
    expect(run("row-('FIELD') = 1.")).to.deep.equal([]);
    expect(run("row-(int) = 1.")).to.deep.equal([]);
  });

});

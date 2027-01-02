import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, variables in list, screen, OLE and generation statements", () => {

  const statements = [
    "ASSIGN LOCAL COPY OF $NAME TO <any>.",
    "ASSIGN LOCAL COPY OF INITIAL ($NAME) TO <any>.",
    "LOOP AT tab INTO row. AT NEW ($NAME). ENDAT. ENDLOOP.",
    "BREAK-POINT $NAME.",
    "CALL DATABASE PROCEDURE ($NAME).",
    "CALL DIALOG 'FOO' EXPORTING name FROM $NAME.",
    "CALL METHOD OF ole 'Open' = $NAME.",
    "CALL METHOD OF ole 'Open' EXPORTING #1 = $NAME.",
    "CALL SCREEN $NAME.",
    "CALL SCREEN 100 STARTING AT $NAME 1.",
    "CALL SELECTION-SCREEN $NAME.",
    "COMMUNICATION INIT ID name DESTINATION $NAME.",
    "COMMIT CONNECTION ($NAME).",
    "ROLLBACK CONNECTION ($NAME).",
    "CREATE OBJECT ole $NAME.",
    "DELETE DYNPRO $NAME.",
    "DELETE TEXTPOOL $NAME LANGUAGE sy-langu.",
    "EXPORT DYNPRO row tab tab tab ID $NAME.",
    "FREE MEMORY ID $NAME.",
    "FREE OBJECT $NAME.",
    "GENERATE DYNPRO row tab tab tab ID name MESSAGE $NAME LINE name WORD name.",
    "GENERATE REPORT name MESSAGE $NAME.",
    "GENERATE SUBROUTINE POOL tab NAME $NAME.",
    "GET PROPERTY OF ole 'Visible' = $NAME.",
    "SET PROPERTY OF ole 'Visible' = $NAME.",
    "LEAVE TO SCREEN $NAME.",
    "LEAVE TO TRANSACTION $NAME.",
    "LEAVE TO LIST-PROCESSING AND RETURN TO SCREEN $NAME.",
    "LOAD REPORT $NAME PART 'LOAD' INTO tab.",
    "MODIFY LINE $NAME.",
    "MODIFY LINE 1 LINE FORMAT COLOR = $NAME.",
    "NEW-PAGE LINE-SIZE $NAME.",
    "ON CHANGE OF $NAME. ENDON.",
    "POSITION $NAME.",
    "PRINT-CONTROL FUNCTION $NAME.",
    "PROVIDE * FROM tab BETWEEN $NAME AND name. ENDPROVIDE.",
    "READ LINE $NAME.",
    "READ LINE 1 LINE VALUE INTO $NAME.",
    "REFRESH CONTROL $NAME FROM SCREEN 100.",
    "RESERVE $NAME LINES.",
    "SCROLL LIST TO PAGE $NAME.",
    "SET CURSOR FIELD $NAME.",
    "SET CURSOR $NAME 1.",
    "SET LANGUAGE $NAME.",
    "SET LEFT SCROLL-BOUNDARY COLUMN $NAME.",
    "SET MARGIN $NAME.",
    "SET SCREEN $NAME.",
    "SET USER-COMMAND $NAME.",
    "SKIP $NAME.",
    "SKIP TO LINE $NAME.",
    "ULINE AT $NAME(10).",
    "WINDOW STARTING AT $NAME 1.",
    "WRITE row-field COLOR = $NAME.",
  ];

  for (const statement of statements) {
    const run = (name: string) => runProgram(`
TYPES: BEGIN OF ty_row,
         field TYPE c LENGTH 1,
       END OF ty_row.
DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH HEADER LINE.
DATA row TYPE ty_row.
DATA ole TYPE c LENGTH 10.
DATA name TYPE i.
FIELD-SYMBOLS <any> TYPE any.
${statement.replace("$NAME", name)}`).map(i => i.getMessage());

    it("fine: " + statement, () => {
      expect(run("name")).to.deep.equal([]);
    });

    it("unknown, reported once: " + statement, () => {
      const messages = run("nope");
      expect(messages.length).to.equal(1, messages.join("\n"));
      expect(messages[0]).to.contain(`"nope" not found`);
    });
  }

  it("PROVIDE, the condition compares components", () => {
    expect(runProgram(`
TYPES: BEGIN OF ty_row,
         begda TYPE d,
         endda TYPE d,
         subty TYPE c LENGTH 4,
       END OF ty_row.
DATA tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY WITH HEADER LINE.
PROVIDE * FROM tab BETWEEN '20260101' AND '20261231' WHERE subty = 'A'.
ENDPROVIDE.`).map(i => i.getMessage())).to.deep.equal([]);
  });

  it("ON CHANGE OF, a system field is only read", () => {
    expect(runProgram("ON CHANGE OF sy-tabix OR sy-index. ENDON.").map(i => i.getMessage())).to.deep.equal([]);
  });

});

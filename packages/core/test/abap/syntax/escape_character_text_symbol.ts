import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Version} from "../../../src/version";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {TextElement} from "../../../src/abap/2_statements/expressions";
import {INode} from "../../../src/abap/nodes/_inode";
import {ExpressionNode} from "../../../src/abap/nodes";

const TOP = `REPORT zfoobar.
TYPES: BEGIN OF ty_row, abc TYPE c LENGTH 3, num TYPE i, END OF ty_row.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING p TYPE clike q TYPE clike OPTIONAL RETURNING VALUE(r) TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
DATA char TYPE c LENGTH 9.
DATA str TYPE string.
DATA num TYPE i.
DATA row TYPE ty_row.
DATA tab TYPE STANDARD TABLE OF ty_row.
DATA strs TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA chars LIKE STANDARD TABLE OF char WITH DEFAULT KEY.
DATA obj TYPE REF TO object.
DATA ref TYPE REF TO data.
DATA ole TYPE voided.
DATA db TYPE voided.
FIELD-SYMBOLS <any> TYPE any.
`;

function parse(abap: string): Registry {
  const config = Config.getDefault(Version.v816).get();
  config.syntax.errorNamespace = ".";
  config.syntax.globalConstants = [];
  config.syntax.ambigiousVoids = ["VOIDED"];
  config.rules = {"check_syntax": true, "parser_error": true};
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFile(new MemoryFile("zfoobar.prog.abap", TOP + abap));
  reg.parse();
  return reg;
}

function run(abap: string): string[] {
  return parse(abap).findIssues().map(i => i.getMessage());
}

/** the names of the nodes and the tokens, without the escape character */
function tree(node: INode): string {
  const name = node.get().constructor.name;
  const children = node.getChildren();
  return children.length > 0
    ? name + "(" + children.map(tree).join(",") + ")"
    : name + ":" + node.getFirstToken().getStr().replace(/^!/, "");
}

function trees(abap: string): string[] {
  return (parse(abap).getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements().map(tree);
}

describe("syntax.ts, the escape character ! in front of a text symbol, !text-001", () => {

  const fine = [
    "WRITE !text-001.",
    "WRITE: / !TEXT-abc, !Text-0_1 COLOR 1.",
    "WRITE !text-001 TO char.",
    "str = !text-001.",
    "MOVE !text-001 TO str.",
    "str = !text-001 && !text-002 && `a`.",
    "num = !text-001 + 1.",
    "num = ( !text-001 ).",
    "str = |{ !text-001 }|.",
    "str = |{ !text-001 WIDTH = 5 PAD = !text-002 }a|.",
    "str = CONV string( !text-001 ).",
    "str = COND #( WHEN num = 1 THEN !text-001 ELSE !text-002 ).",
    "str = to_upper( !text-001 ).",
    "str = condense( val = !text-001 del = !text-002 ).",
    "num = strlen( !text-001 ).",
    "str = lcl=>m( !text-001 ).",
    "str = lcl=>m( p = !text-001 q = !text-002 ).",
    "CALL METHOD lcl=>m EXPORTING p = !text-001.",
    "CALL FUNCTION 'ZFOO' DESTINATION !text-001 EXPORTING p = !text-002.",
    "PERFORM foo USING !text-001.\nFORM foo USING p.\nENDFORM.",
    "PERFORM !text-001 IN PROGRAM zfoo.",
    "IF str = !text-001 AND !text-002 IS NOT INITIAL.\nENDIF.",
    "IF !text-001 BETWEEN !text-002 AND !text-003 OR NOT str CP !text-001.\nENDIF.",
    "CASE !text-001.\nWHEN !text-002 OR !text-003.\nENDCASE.",
    "MESSAGE !text-001 TYPE 'I'.",
    "MESSAGE ID !text-001 TYPE !text-002 NUMBER !text-003 WITH !text-004.",
    "CONCATENATE !text-001 !text-002 INTO str SEPARATED BY !text-003.",
    "SPLIT !text-001 AT !text-002 INTO TABLE strs.",
    "REPLACE ALL OCCURRENCES OF !text-001 IN str WITH !text-002.",
    "FIND !text-001 IN str.",
    "APPEND !text-001 TO strs.",
    "INSERT !text-001 INTO TABLE chars.",
    "strs = VALUE #( ( !text-001 ) ).",
    "tab = VALUE #( ( abc = !text-001 ) ).",
    "READ TABLE tab INTO row WITH KEY abc = !text-001.",
    "LOOP AT tab INTO row WHERE abc = !text-001.\nENDLOOP.",
    "ASSIGN !text-001 TO <any>.",
    "ASSIGN COMPONENT !text-001 OF STRUCTURE row TO <any>.",
    "GET REFERENCE OF !text-001 INTO ref.",
    "SET PARAMETER ID !text-001 FIELD !text-002.",
    "DELETE tab WHERE abc = !text-001.",
    "GET PROPERTY OF ole !text-001 = num.",
    "CALL METHOD OF ole !text-001.",
    "SUBMIT zfoo WITH p = !text-001.",
    "SELECTION-SCREEN COMMENT 1(10) !text-001.",
    "SELECTION-SCREEN COMMENT /1(10) !text-001 FOR FIELD p.\nPARAMETERS p TYPE i.",
    "SELECTION-SCREEN BEGIN OF BLOCK b WITH FRAME TITLE !text-001.\nSELECTION-SCREEN END OF BLOCK b.",
    "SELECTION-SCREEN PUSHBUTTON 1(10) !text-001 USER-COMMAND !text-002.",
    "SELECTION-SCREEN BEGIN OF SCREEN 200 TITLE !text-001.\nSELECTION-SCREEN END OF SCREEN 200.",
    "PARAMETERS p AS CHECKBOX USER-COMMAND !text-001.",
    "PARAMETERS p TYPE c LENGTH 5 DEFAULT !text-001.",
    "CLASS foo DEFINITION.\nPUBLIC SECTION.\nMETHODS m IMPORTING p TYPE clike DEFAULT !text-001.\nENDCLASS.\n"
      + "CLASS foo IMPLEMENTATION.\nMETHOD m.\nENDMETHOD.\nENDCLASS.",
  ];
  for (const abap of fine) {
    it("fine: " + abap.replace(/\n/g, " "), () => {
      expect(run(abap)).to.deep.equal([]);
      expect(trees(abap)).to.deep.equal(trees(abap.replace(/!/g, "")));
    });
  }

  it("the text symbol is an expression of its own", () => {
    const statements = (parse("WRITE !text-001.").getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements();
    const found: ExpressionNode | undefined = statements[statements.length - 1].findFirstExpression(TextElement);
    expect(found?.concatTokens()).to.equal("!text-001");
  });

  it("ABAP SQL", () => {
    for (const abap of ["SELECT SINGLE * FROM voided INTO db WHERE field = !text-001.",
      "SELECT SINGLE * FROM voided INTO @db WHERE field = @!text-001."]) {
      expect(trees(abap)).to.deep.equal(trees(abap.replace(/!/g, "")));
      expect(run(abap)).to.deep.equal(['Database table or view "voided" not found']);
    }
  });

  it("a component of a structure text, its name does not have three characters", () => {
    const text = "DATA: BEGIN OF text, name TYPE c LENGTH 5, END OF text.\n";
    expect(run(text + "WRITE !text-name.\n!text-name = 'A'.\nWRITE !text-name+1(2).")).to.deep.equal([]);
  });

  // not possible without the escape character either, or it is not in front of the name
  const wrong = [
    "str = !text-001+0(3).",
    "str = !text-01.",
    "str = !text-0001.",
    "str = !text-001-abc.",
    "str = !!text-001.",
    "str = ! text-001.",
    "str = text-!001.",
    "str = 'abc'(!001).",
    "!text-001 = 'A'.",
    "WRITE num TO !text-001.",
    "DATA(foo) = !text-001.",
    "DATA foo TYPE c LENGTH 5 VALUE !text-001.",
    "CALL FUNCTION !text-001.",
  ];
  for (const abap of wrong) {
    it("error: " + abap, () => {
      expect(run(abap).length).to.be.greaterThan(0);
    });
  }

  // the escape character is not possible in the parentheses, other than in ABAP SQL and SELECT-OPTIONS
  const parentheses = [
    "PERFORM (!text-001) IN PROGRAM zfoo.",
    "PERFORM foo IN PROGRAM (!text-001).",
    "ASSIGN (!text-001) TO <any>.",
    "ASSIGN lcl=>(!text-001) TO <any>.",
    "ASSIGN row-(!text-001) TO <any>.",
    "CALL METHOD obj->(!text-001).",
    "CREATE OBJECT obj TYPE (!text-001).",
    "CREATE DATA ref TYPE (!text-001).",
    "SORT tab BY (!text-001).",
    "LOOP AT tab INTO row WHERE (!text-001).\nENDLOOP.",
    "READ TABLE tab INTO row WITH KEY (!text-001) = 1.",
    "row = tab[ (!text-001) = 1 ].",
    "SUBMIT (!text-001).",
    "WRITE (!text-001) TO char.",
    "MODIFY (!text-001) FROM db.",
    "DELETE FROM (!text-001).",
    "COMMIT CONNECTION (!text-001).",
    "PARAMETERS p LIKE (!text-001).",
    "str = row-(!text-001).",
    "str = tab[ 1 ]-(!text-001).",
    "str = CAST ty_row( ref )->(!text-001).",
    "row-(!text-001) = 'A'.",
  ];
  for (const abap of parentheses) {
    it("error in parentheses: " + abap.replace(/\n/g, " "), () => {
      expect(run(abap).length).to.be.greaterThan(0);
    });
  }

});

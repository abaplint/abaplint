import {expect} from "chai";
import {Issue, MemoryFile, Registry} from "../../src";
import {AbapdocEmpty} from "../../src/rules";
import {testRule} from "./_utils";

function definition(abap: string): string {
  return `CLASS lcl_foo DEFINITION.\n  PUBLIC SECTION.\n${abap}\nENDCLASS.\nCLASS lcl_foo IMPLEMENTATION.\nENDCLASS.`;
}

testRule([
  // a @parameter with nothing after the bar
  {abap: definition(`"! Does something\n"! @parameter client |\nMETHODS run IMPORTING client TYPE i.`), cnt: 1},
  {abap: definition(`"! Does something\n"! @parameter client |   \nMETHODS run IMPORTING client TYPE i.`), cnt: 1},
  {abap: definition(`"! @parameter a |\n"! @parameter b |\nMETHODS run IMPORTING a TYPE i b TYPE i.`), cnt: 2},
  // a block whose lines are all empty, in front of the class and inside it
  {abap: `"!\nCLASS lcl_foo DEFINITION.\nENDCLASS.\nCLASS lcl_foo IMPLEMENTATION.\nENDCLASS.`, cnt: 1},
  {abap: `"!\n"!\nINTERFACE lif_foo.\nENDINTERFACE.`, cnt: 1},
  {abap: definition(`"!\nDATA mv_foo TYPE string.`), cnt: 1},
  // an empty last line, directly in front of the declaration
  {abap: definition(`"! Does something\n"!\nMETHODS run.`), cnt: 1},
  {abap: `INTERFACE lif_foo.\n  "! Does something\n  "!\n  METHODS run.\nENDINTERFACE.`, cnt: 1},

  // an empty line between two lines with text separates paragraphs
  {abap: definition(`"! Does something\n"!\n"! @parameter client | the client\nMETHODS run IMPORTING client TYPE i.`), cnt: 0},
  {abap: definition(`"! @parameter client | the client\nMETHODS run IMPORTING client TYPE i.`), cnt: 0},
  {abap: `"! Some class\nCLASS lcl_foo DEFINITION.\nENDCLASS.\nCLASS lcl_foo IMPLEMENTATION.\nENDCLASS.`, cnt: 0},
  // a bar inside the text, and text after the bar on the same line
  {abap: definition(`"! @parameter client | a | b\nMETHODS run IMPORTING client TYPE i.`), cnt: 0},
  // plain comments are not ABAP Doc
  {abap: definition(`"\n" @parameter client |\nMETHODS run IMPORTING client TYPE i.`), cnt: 0},
  // outside a definition this rule does not look
  {abap: `"!\nDATA gv_foo TYPE string.`, cnt: 0},
  {abap: `FORM foo.\n  "!\n  DATA lv_foo TYPE string.\nENDFORM.`, cnt: 0},
], AbapdocEmpty);

async function findIssues(abap: string): Promise<readonly Issue[]> {
  const reg = new Registry().addFile(new MemoryFile("zcl_foobar.clas.abap", abap));
  await reg.parseAsync();
  const rule = new AbapdocEmpty();
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

describe("Rule: abapdoc_empty, message and position", () => {

  it("the @parameter line and the empty last line", async () => {
    const issues = await findIssues(`"!
CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    "! Does something
    "!
    "! @parameter client |
    "! @parameter result | the result
    METHODS run
      IMPORTING client TYPE i
      RETURNING VALUE(result) TYPE i.
    "! Other
    "!
    METHODS other.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
  METHOD other.
  ENDMETHOD.
ENDCLASS.`);
    expect(issues.map(i => i.getStart().getRow() + ": " + i.getMessage())).to.deep.equal([
      "1: Empty documentation is not allowed",
      "6: Empty documentation is not allowed, the @parameter has no text",
      "12: Empty documentation is not allowed, remove the empty last line",
    ]);
  });

});

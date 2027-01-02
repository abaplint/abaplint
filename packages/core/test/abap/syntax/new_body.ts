import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";

const setup = `
TYPES: BEGIN OF ty,
         f TYPE i,
         s TYPE string,
       END OF ty.
TYPES tty TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
TYPES ty_strings TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
TYPES ty_n TYPE STANDARD TABLE OF n WITH DEFAULT KEY.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING p TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_optional DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING p TYPE i OPTIONAL.
    METHODS run.
ENDCLASS.
CLASS lcl_optional IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_plain DEFINITION.
ENDCLASS.
CLASS lcl_plain IMPLEMENTATION.
ENDCLASS.
DATA st TYPE ty.
DATA tab TYPE tty.
DATA stab TYPE ty_strings.
DATA iref TYPE REF TO i.
DATA stref TYPE REF TO ty.
DATA tref TYPE REF TO ty_strings.
DATA nref TYPE REF TO ty_n.
DATA ttref TYPE REF TO tty.
DATA oref TYPE REF TO lcl.
DATA optional TYPE REF TO lcl_optional.
DATA plain TYPE REF TO lcl_plain.
DATA void TYPE REF TO cl_void.
`;

function run(code: string): string[] {
  return runProgram(setup + code).map(i => i.getMessage());
}

/** the syntax check skips statements with parser errors */
function unknownStatements(code: string): string[] {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", setup + code)).parse();
  const statements = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements();
  return statements.filter(s => s.get() instanceof Unknown).map(s => s.concatTokens());
}

describe("syntax.ts, NEW with LET, FOR, BASE, LINES OF and default components", () => {

  const valid = [
    "stref = NEW ty( LET a = 1 IN f = a ).",
    "stref = NEW #( LET a = 1 b = `x` IN f = a s = b ).",
    "iref = NEW i( LET a = 1 IN a ).",
    "iref = NEW i( LET a = 1 IN a + 1 ).",
    "oref = NEW lcl( LET a = 1 IN p = a ).",
    "oref = NEW lcl( LET a = 1 IN a ).",
    "oref = NEW #( LET a = 1 IN a + 1 ).",
    "tref = NEW ty_strings( LET a = `x` IN ( a ) ).",
    "tref = NEW ty_strings( LET a = `x` IN ( a ) ( a ) ).",
    "ttref = NEW tty( LET a = 1 IN ( f = a ) ).",
    "ttref = NEW tty( LET a = tab IN a ).",
    "tref = NEW ty_strings( FOR a = 1 THEN a + 1 WHILE a < 3 ( |{ a }| ) ).",
    "ttref = NEW tty( FOR a IN tab ( a ) ).",
    "ttref = NEW tty( FOR a IN tab ( f = a-f ) ).",
    "ttref = NEW tty( LET a = 1 IN FOR b IN tab ( f = a ) ).",
    "ttref = NEW #( LET a = 1 IN BASE tab FOR b IN tab WHERE ( f = 1 ) LET c = b-f IN ( f = c ) ( LINES OF tab FROM 2 ) ).",
    "tref = NEW ty_strings( ( LINES OF stab ) ).",
    "ttref = NEW tty( ( LINES OF tab ) ( ) ).",
    "tref = NEW ty_strings( BASE stab ( `x` ) ).",
    "stref = NEW ty( BASE st f = 1 ).",
    "stref = NEW ty( LET a = 1 IN BASE st f = a ).",
    "ttref = NEW tty( f = 1 ( s = `a` ) ( s = `b` ) ).",
    "tref = NEW ty_strings( ).",
    // a single row, its source must fit the row type
    "tref = NEW ty_strings( ( `a` ) ).",
    "tref = NEW ty_strings( ( |a| ) ).",
    "tref = NEW ty_strings( ( 'a' && 'b' ) ).",
    "tref = NEW #( ( `a` ) ).",
    "stref = NEW ty( ).",
    // nothing after LET, the constructor has no obligatory parameter
    "optional = NEW lcl_optional( LET a = 1 IN ).",
    "optional = NEW #( LET a = 1 b = a IN ).",
    "plain = NEW lcl_plain( LET a = 1 IN ).",
    "DATA(inline) = NEW lcl_optional( LET a = 1 IN ).",
    "NEW lcl_optional( LET a = 1 IN )->run( ).",
    "void = NEW cl_void( LET a = 1 IN ).",
    // the same names again, the scope of LET and FOR ends with the expression
    "stref = NEW ty( LET a = 1 IN f = a ).\nstref = NEW ty( LET a = 2 IN f = a ).",
    "ttref = NEW tty( FOR a IN tab ( a ) ).\nttref = NEW tty( FOR a IN tab ( a ) ).",
    // unknown class
    "void = NEW cl_void( LET a = 1 IN p = a ).",
    "void = NEW #( LET a = 1 IN a ).",
    "void = NEW #( FOR a IN tab ( f = a-f ) ).",
  ];
  for (const code of valid) {
    it(code, () => {
      expect(unknownStatements(code)).to.deep.equal([]);
      expect(run(code)).to.deep.equal([]);
    });
  }

  const invalid = [
    ["the LET variable after the expression", "stref = NEW ty( LET a = 1 IN f = a ).\nWRITE a."],
    ["the LET variable of a constructor after the expression", "oref = NEW lcl( LET a = 1 IN p = a ).\nWRITE a."],
    ["the FOR variable after the expression", "ttref = NEW tty( FOR a IN tab ( a ) ).\nWRITE a-f."],
    ["nothing after LET, obligatory constructor parameter", "oref = NEW lcl( LET a = 1 IN )."],
    ["nothing after LET, obligatory constructor parameter, inferred", "oref = NEW #( LET a = 1 IN )."],
    ["nothing after LET, structure", "stref = NEW ty( LET a = 1 IN )."],
    ["nothing after LET, inferred structure", "stref = NEW #( LET a = 1 IN )."],
    ["nothing after LET, elementary type", "iref = NEW i( LET a = 1 IN )."],
    ["nothing after LET, table", "ttref = NEW tty( LET a = 1 IN )."],
    ["nothing after LET, the LET variable after the expression", "plain = NEW lcl_plain( LET a = 1 IN ).\nWRITE a."],
    ["nothing after LET, unknown variable in LET", "plain = NEW lcl_plain( LET a = unknown IN )."],
    ["unknown variable in LET", "oref = NEW lcl( LET a = unknown IN p = a )."],
    ["unknown variable in a row", "ttref = NEW tty( FOR a IN tab ( f = unknown ) )."],
    ["unknown variable in BASE", "stref = NEW ty( BASE unknown f = 1 )."],
    ["rows for a class", "oref = NEW lcl( FOR a IN tab ( a-f ) )."],
    ["more than one row for a class", "oref = NEW lcl( ( 1 ) ( 2 ) )."],
    ["rows for a structure", "stref = NEW ty( ( f = 1 ) )."],
    ["component given as default and in the row", "ttref = NEW tty( f = 1 ( f = 2 ) )."],
    ["text literal as the single row of a string table", "tref = NEW ty_strings( ( 'a' ) )."],
    ["text literal as the single row of a string table, inferred", "tref = NEW #( ( 'a' ) )."],
    ["text literal as one of the rows of a string table", "tref = NEW ty_strings( ( `a` ) ( 'b' ) )."],
    ["text literal as the single row of a numeric text table", "nref = NEW ty_n( ( '1' ) )."],
  ];
  for (const [title, code] of invalid) {
    it("error, " + title, () => {
      expect(unknownStatements(code)).to.deep.equal([]);
      expect(run(code).length).to.equal(1);
    });
  }

});

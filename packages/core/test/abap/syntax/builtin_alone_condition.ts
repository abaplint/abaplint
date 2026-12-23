import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Version} from "../../../src/version";

const definitions = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS strlen IMPORTING val TYPE string RETURNING VALUE(r) TYPE i.
    METHODS xsdbool IMPORTING val TYPE i RETURNING VALUE(r) TYPE i.
    METHODS run.
ENDCLASS.
CLASS lsub DEFINITION INHERITING FROM lcl.
  PUBLIC SECTION.
    METHODS sub.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD strlen.
  ENDMETHOD.
  METHOD xsdbool.
  ENDMETHOD.
  METHOD run.
    IF strlen( \`a\` ) AND me->strlen( \`a\` ) AND me->xsdbool( 1 ).
    ENDIF.
  ENDMETHOD.
ENDCLASS.
CLASS lsub IMPLEMENTATION.
  METHOD sub.
    IF strlen( \`a\` ).
    ENDIF.
  ENDMETHOD.
ENDCLASS.
DATA gv_num TYPE i.
DATA gt_num TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA go_ref TYPE REF TO lcl.
START-OF-SELECTION.
`;

function run(code: string, config = Config.getDefault()): string[] {
  const reg = new Registry(config).addFile(new MemoryFile("zfoobar.prog.abap", definitions + code)).parse();
  return reg.findIssues().filter(i => ["parser_error", "check_syntax"].includes(i.getKey())).map(i => i.getMessage());
}

function message(name: string): string {
  return `Built-in function "${name}" is not a predicate function and cannot be a condition by itself`;
}

describe("syntax, a built-in function alone as a condition", () => {

  const ok = [
    "IF contains( val = 'a' sub = 'b' ). ENDIF.",
    "IF contains_any_of( val = 'a' sub = 'b' ). ENDIF.",
    "IF contains_any_not_of( val = 'a' sub = 'b' ). ENDIF.",
    "IF NOT matches( val = 'a' regex = 'b' ). ENDIF.",
    "IF line_exists( gt_num[ 1 ] ) AND ( line_exists( gt_num[ 2 ] ) ). ENDIF.",
    "CHECK line_exists( gt_num[ 1 ] ).",
    "DATA(gv_a) = xsdbool( line_exists( gt_num[ 1 ] ) ).",
    "IF go_ref->strlen( `a` ). ENDIF.",
    "IF strlen( 'a' ) > 0 AND lines( gt_num ) IS INITIAL. ENDIF.",
    "IF xsdbool( gv_num = 1 ) = abap_true. ENDIF.",
  ];
  for (const code of ok) {
    it("ok, " + code, () => {
      expect(run(code)).to.deep.equal([]);
    });
  }

  const errors: [string, string][] = [
    ["IF strlen( 'a' ). ENDIF.", "strlen"],
    ["IF gv_num = 1. ELSEIF strlen( 'a' ). ENDIF.", "strlen"],
    ["IF gv_num = 1 AND ( strlen( 'a' ) ). ENDIF.", "strlen"],
    ["IF lines( gt_num ). ENDIF.", "lines"],
    ["IF NOT to_upper( 'a' ). ENDIF.", "to_upper"],
    ["IF utclong_current( ). ENDIF.", "utclong_current"],
    ["WHILE abs( gv_num ). ENDWHILE.", "abs"],
    ["CHECK strlen( 'a' ).", "strlen"],
    ["ASSERT condense( 'a' ).", "condense"],
    ["WAIT FOR ASYNCHRONOUS TASKS UNTIL strlen( 'a' ).", "strlen"],
    ["DATA(gt_a) = VALUE string_table( FOR i = 1 UNTIL strlen( 'a' ) ( |a| ) ).", "strlen"],
    ["DATA(gv_a) = xsdbool( strlen( 'a' ) ).", "strlen"],
    ["DATA(gv_a) = boolc( strlen( 'a' ) ).", "strlen"],
    ["DATA(gv_a) = boolx( bool = strlen( 'a' ) bit = 1 ).", "strlen"],
    ["DATA(gv_a) = COND i( WHEN strlen( 'a' ) THEN 1 ).", "strlen"],
    ["IF xsdbool( gv_num = 1 ). ENDIF.", "xsdbool"],
    ["IF boolc( gv_num = 1 ). ENDIF.", "boolc"],
  ];
  for (const [code, name] of errors) {
    it("error, " + code, () => {
      expect(run(code)).to.deep.equal([message(name)]);
    });
  }

  it("error, the arguments are still checked", () => {
    expect(run("IF strlen( gv_unknown ). ENDIF.").length).to.equal(2);
  });

  it("error before 7.40 SP08, reported as a predicative method call", () => {
    const code = "REPORT zfoobar.\nIF strlen( 'a' ).\nENDIF.";
    const reg = new Registry(Config.getDefault(Version.v702)).addFile(new MemoryFile("zfoobar.prog.abap", code)).parse();
    const issues = reg.findIssues().filter(i => i.getKey() === "check_syntax").map(i => i.getMessage());
    expect(issues.length).to.equal(1);
    expect(issues[0]).to.contain("Predicative method calls require");
  });

  it("not checked for open-abap", () => {
    expect(run("IF strlen( 'a' ). ENDIF.", Config.getDefault(Version.OpenABAP))
      .filter(m => m.startsWith("Built-in"))).to.deep.equal([]);
  });

});

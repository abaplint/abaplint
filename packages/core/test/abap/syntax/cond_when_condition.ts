import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";

const definitions = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA flag TYPE c LENGTH 1.
    METHODS is RETURNING VALUE(r) TYPE abap_bool.
    METHODS num RETURNING VALUE(r) TYPE i.
    CLASS-METHODS get RETURNING VALUE(r) TYPE REF TO lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD is.
  ENDMETHOD.
  METHOD num.
  ENDMETHOD.
  METHOD get.
  ENDMETHOD.
ENDCLASS.
DATA gv_num TYPE i.
DATA gt_num TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA gt_range TYPE RANGE OF i.
DATA go_ref TYPE REF TO lcl.
FIELD-SYMBOLS <gv_flag> TYPE abap_bool.
SELECT-OPTIONS s_num FOR gv_num.
START-OF-SELECTION.
`;

function run(condition: string): string[] {
  const abap = definitions + `  DATA(gv_res) = COND i( WHEN ${condition} THEN 1 ELSE 2 ).`;
  const config = Config.getDefault();
  const reg = new Registry(config).addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
  return reg.findIssues().filter(i => ["parser_error", "check_syntax"].includes(i.getKey())).map(i => i.getKey());
}

describe("syntax, the condition after WHEN of COND", () => {

  const ok = [
    "go_ref->is( )",
    "NOT go_ref->is( )",
    "( go_ref->is( ) )",
    "go_ref->num( )",
    "lcl=>get( )->is( )",
    "NEW lcl( )->is( )",
    "CAST lcl( go_ref )->is( )",
    "line_exists( gt_num[ 1 ] )",
    "contains( val = 'a' sub = 'b' )",
    "xsdbool( gv_num = 1 ) = abap_true",
    "( s_num )",
    "gv_num IN gt_range AND go_ref->flag IS INITIAL",
    "( gv_num + 1 ) * 2 > 3",
    "gv_num = 1 THEN 1 WHEN go_ref IS BOUND",
    "<gv_flag> IS ASSIGNED",
  ];
  for (const condition of ok) {
    it("ok, " + condition, () => {
      expect(run(condition)).to.deep.equal([]);
    });
  }

  const notParsed = [
    "<gv_flag>",
    "1",
    "'X'",
    "|a|",
    "gv_num + 1",
    "gt_num[ 1 ]",
    "go_ref->flag",
    "CONV abap_bool( 'X' )",
    "gv_num = 1 THEN 1 WHEN 'X'",
  ];
  for (const condition of notParsed) {
    it("error, " + condition, () => {
      expect(run(condition)).to.deep.equal(["parser_error"]);
    });
  }

});

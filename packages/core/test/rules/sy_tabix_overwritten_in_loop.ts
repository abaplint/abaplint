import {expect} from "chai";
import {SyTabixOverwrittenInLoop} from "../../src/rules";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {testRule} from "./_utils";

const tests = [
  {abap: "parser error", cnt: 0},
  {abap: "WRITE hello.", cnt: 0},

  // sy-tabix set by a statement on another table
  {abap: `LOOP AT lt_a INTO ls_a.
  READ TABLE lt_b INTO DATA(ls_b) INDEX 1.
  MODIFY lt_a FROM ls_a INDEX sy-tabix.
ENDLOOP.`, cnt: 1},
  {abap: `LOOP AT lt_a INTO ls_a.
  READ TABLE lt_b INTO ls_b WITH KEY id = ls_a-id.
  ls_a-value = ls_b-value.
  MODIFY lt_a INDEX sy-tabix FROM ls_a TRANSPORTING value.
ENDLOOP.`, cnt: 1},
  {abap: `LOOP AT lt_a INTO ls_a.
  APPEND ls_a TO lt_b.
  INSERT ls_new INTO lt_a INDEX sy-tabix.
ENDLOOP.`, cnt: 1},
  {abap: `LOOP AT lt_a INTO ls_a.
  INSERT ls_a INTO TABLE lt_b.
  READ TABLE lt_a INTO ls_prev INDEX sy-tabix.
ENDLOOP.`, cnt: 1},
  {abap: `LOOP AT lt_a ASSIGNING <ls_a>.
  COLLECT <ls_a> INTO lt_sum.
  IF lv_flag = abap_true.
    MODIFY lt_a FROM <ls_a> INDEX sy-tabix.
  ENDIF.
ENDLOOP.`, cnt: 1},
  {abap: `LOOP AT lt_a INTO ls_a.
  IF lv_flag = abap_true.
    READ TABLE lt_b INTO ls_b INDEX 1.
  ENDIF.
  MODIFY lt_a FROM ls_a INDEX sy-tabix.
ENDLOOP.`, cnt: 1},
  // the read of the same table is not the closest
  {abap: `LOOP AT lt_a INTO ls_a.
  READ TABLE lt_a INTO ls_x WITH KEY id = 1.
  READ TABLE lt_b INTO ls_b INDEX 1.
  MODIFY lt_a FROM ls_a INDEX sy-tabix.
ENDLOOP.`, cnt: 1},
  // the outer loop's table inside a nested loop
  {abap: `LOOP AT lt_a INTO ls_a.
  LOOP AT lt_b INTO ls_b.
    MODIFY lt_a FROM ls_a INDEX sy-tabix.
  ENDLOOP.
ENDLOOP.`, cnt: 1},
  {abap: `LOOP AT lt_a INTO ls_a.
  LOOP AT lt_b INTO ls_b.
    READ TABLE lt_c INTO ls_c INDEX 1.
    MODIFY lt_a FROM ls_a INDEX sy-tabix.
  ENDLOOP.
ENDLOOP.`, cnt: 1},
  {abap: `LOOP AT me->mt_a INTO ls_a.
  READ TABLE lt_b INTO ls_b INDEX 1.
  modify me->mt_a from ls_a index SY-TABIX.
ENDLOOP.`, cnt: 1},

  // read-then-modify of the row just found
  {abap: `LOOP AT lt_a INTO ls_a.
  READ TABLE lt_a INTO ls_x WITH KEY id = ls_a-parent.
  MODIFY lt_a FROM ls_x INDEX sy-tabix.
ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_a INTO ls_a.
  READ TABLE lt_b INTO ls_b INDEX 1.
  READ TABLE lt_a INTO ls_x WITH KEY id = ls_b-id.
  " the row found
  MODIFY lt_a FROM ls_x INDEX sy-tabix.
ENDLOOP.`, cnt: 0},
  // sy-tabix copied first
  {abap: `LOOP AT lt_a INTO ls_a.
  DATA(lv_tabix) = sy-tabix.
  READ TABLE lt_b INTO ls_b INDEX 1.
  MODIFY lt_a FROM ls_a INDEX lv_tabix.
ENDLOOP.`, cnt: 0},
  // nothing sets sy-tabix in between
  {abap: `LOOP AT lt_a INTO ls_a.
  ls_a-value = 1.
  MODIFY lt_a FROM ls_a INDEX sy-tabix.
ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_a INTO ls_a.
  MODIFY lt_a FROM ls_a INDEX sy-tabix.
  READ TABLE lt_b INTO ls_b INDEX 1.
ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_a INTO ls_a.
  lo_obj->run( ).
  MODIFY lt_a FROM ls_a INDEX sy-tabix.
ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_a INTO ls_a.
  DO 3 TIMES.
    MODIFY lt_a FROM ls_a INDEX sy-tabix.
  ENDDO.
ENDLOOP.`, cnt: 0},
  // only in another branch
  {abap: `LOOP AT lt_a INTO ls_a.
  IF lv_flag = abap_true.
    READ TABLE lt_b INTO ls_b INDEX 1.
  ELSE.
    MODIFY lt_a FROM ls_a INDEX sy-tabix.
  ENDIF.
ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_a INTO ls_a.
  CASE ls_a-kind.
    WHEN 1.
      APPEND ls_a TO lt_b.
    WHEN 2.
      MODIFY lt_a FROM ls_a INDEX sy-tabix.
  ENDCASE.
ENDLOOP.`, cnt: 0},
  // a nested loop that ended before
  {abap: `LOOP AT lt_a INTO ls_a.
  LOOP AT lt_b INTO ls_b.
    READ TABLE lt_c INTO ls_c INDEX 1.
  ENDLOOP.
  MODIFY lt_a FROM ls_a INDEX sy-tabix.
ENDLOOP.`, cnt: 0},
  // the table is not the loop's, a parallel table of the read
  {abap: `LOOP AT lt_a INTO ls_a.
  READ TABLE lt_keys TRANSPORTING NO FIELDS WITH KEY id = ls_a-id.
  READ TABLE lt_values INTO ls_value INDEX sy-tabix.
ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_a INTO ls_a.
  LOOP AT lt_b INTO ls_b.
    MODIFY lt_b FROM ls_b INDEX sy-tabix.
  ENDLOOP.
ENDLOOP.`, cnt: 0},
  {abap: `READ TABLE lt_b INTO ls_b INDEX 1.
MODIFY lt_a FROM ls_a INDEX sy-tabix.`, cnt: 0},
  // DELETE is delete_index_in_loop
  {abap: `LOOP AT lt_a INTO ls_a.
  READ TABLE lt_b INTO ls_b INDEX 1.
  DELETE lt_a INDEX sy-tabix.
ENDLOOP.`, cnt: 0},
  // the loop is in another method
  {abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS a.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD a.
    READ TABLE mt_b INTO ms_b INDEX 1.
    MODIFY mt_a FROM ms_a INDEX sy-tabix.
  ENDMETHOD.
ENDCLASS.`, cnt: 0},
];

testRule(tests, SyTabixOverwrittenInLoop);

describe("Rule: sy_tabix_overwritten_in_loop, message and position", () => {
  it("reports the statement using sy-tabix and names the statement setting it", async () => {
    const abap = `LOOP AT lt_a INTO ls_a.
  READ TABLE lt_b INTO ls_b INDEX 1.
  MODIFY lt_a FROM ls_a INDEX sy-tabix.
ENDLOOP.`;
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    const issues = new SyTabixOverwrittenInLoop().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getStart().getRow()).to.equal(3);
    expect(issues[0].getMessage()).to.equal("sy-tabix is set by the READ TABLE in line 2, not the index of the loop over lt_a");
  });
});

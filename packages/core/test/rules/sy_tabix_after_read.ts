import {expect} from "chai";
import {SyTabixAfterRead} from "../../src/rules";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {testRule} from "./_utils";

const tests = [
  {abap: "parser error", cnt: 0},
  {abap: "WRITE 'abc'.", cnt: 0},

  // sy-tabix taken as the index, nothing checks that a row was found
  {abap: `READ TABLE mt_variant WITH KEY selkz = abap_true TRANSPORTING NO FIELDS.
lv_index = sy-tabix.
IF lv_index <= 0.
  RETURN.
ENDIF.
READ TABLE mt_variant_db INDEX lv_index ASSIGNING <ls_db>.`, cnt: 1},
  {abap: `READ TABLE lt_rows WITH KEY id = 1 INTO DATA(ls_row).
lv_index = sy-tabix.`, cnt: 1},
  {abap: `READ TABLE lt_rows WITH KEY id = 1 TRANSPORTING NO FIELDS.
READ TABLE lt_other INDEX sy-tabix INTO DATA(ls_other).`, cnt: 1},
  {abap: `READ TABLE lt_rows WITH KEY id = 1 TRANSPORTING NO FIELDS.
IF sy-tabix > 0.
  DELETE lt_rows INDEX sy-tabix.
ENDIF.`, cnt: 1},
  {abap: `READ TABLE lt_rows WITH KEY id = 1 TRANSPORTING NO FIELDS.
WRITE 'a'.
IF lv_flag = abap_true.
  lv_index = sy-tabix.
ENDIF.`, cnt: 1},
  {abap: `IF lv_flag = abap_true.
  READ TABLE lt_rows WITH KEY id = 1 TRANSPORTING NO FIELDS.
ELSE.
  WRITE 'b'.
ENDIF.
lv_index = sy-tabix.`, cnt: 1},

  // sy-subrc checked first
  {abap: `READ TABLE it WITH KEY k = 1 TRANSPORTING NO FIELDS.
IF sy-subrc = 0.
  lv_index = sy-tabix.
ENDIF.`, cnt: 0},
  {abap: `READ TABLE it WITH KEY k = 1 TRANSPORTING NO FIELDS.
IF sy-subrc <> 0.
  RETURN.
ENDIF.
lv_index = sy-tabix.`, cnt: 0},
  {abap: `READ TABLE it WITH KEY k = 1 TRANSPORTING NO FIELDS.
CHECK sy-subrc = 0.
lv_index = sy-tabix.`, cnt: 0},
  {abap: `READ TABLE it WITH KEY k = 1 TRANSPORTING NO FIELDS.
lv_index = COND #( WHEN sy-subrc = 0 THEN sy-tabix ).`, cnt: 0},
  // the target checked instead
  {abap: `READ TABLE it WITH KEY k = 1 ASSIGNING FIELD-SYMBOL(<ls_row>).
IF <ls_row> IS ASSIGNED.
  lv_index = sy-tabix.
ENDIF.`, cnt: 0},
  {abap: `READ TABLE it WITH KEY k = 1 REFERENCE INTO lr_row.
IF lr_row IS NOT BOUND.
  RETURN.
ENDIF.
lv_index = sy-tabix.`, cnt: 0},

  // the insert position idiom
  {abap: `READ TABLE lt_sorted WITH KEY k = lv_k BINARY SEARCH TRANSPORTING NO FIELDS.
lv_index = sy-tabix.
INSERT ls_row INTO lt_sorted INDEX lv_index.`, cnt: 0},
  {abap: `READ TABLE lt_sorted WITH TABLE KEY k = lv_k TRANSPORTING NO FIELDS.
INSERT ls_row INTO lt_sorted INDEX sy-tabix.`, cnt: 0},

  // sy-tabix changed or possibly changed in between
  {abap: `READ TABLE lt_rows WITH KEY id = 1 TRANSPORTING NO FIELDS.
READ TABLE lt_rows WITH KEY id = 2 TRANSPORTING NO FIELDS.
IF sy-subrc = 0.
  lv_index = sy-tabix.
ENDIF.`, cnt: 0},
  {abap: `READ TABLE lt_rows WITH KEY id = 1 TRANSPORTING NO FIELDS.
APPEND ls_row TO lt_rows.
lv_index = sy-tabix.`, cnt: 0},
  {abap: `READ TABLE lt_rows WITH KEY id = 1 TRANSPORTING NO FIELDS.
lo_obj->run( ).
lv_index = sy-tabix.`, cnt: 0},
  {abap: `READ TABLE lt_rows WITH KEY id = 1 TRANSPORTING NO FIELDS.
LOOP AT lt_rows INTO DATA(ls_row).
  lv_index = sy-tabix.
ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  lv_index = sy-tabix.
ENDLOOP.`, cnt: 0},
  {abap: `READ TABLE lt_rows WITH KEY id = 1 TRANSPORTING NO FIELDS.
RETURN.`, cnt: 0},
  // a built-in function does not change sy-tabix
  {abap: `READ TABLE lt_rows WITH KEY id = 1 TRANSPORTING NO FIELDS.
lv_count = lines( lt_rows ).
lv_index = sy-tabix.`, cnt: 1},
  // the read ends with the method
  {abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS a.
    METHODS b.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD a.
    READ TABLE mt_rows WITH KEY id = 1 TRANSPORTING NO FIELDS.
  ENDMETHOD.
  METHOD b.
    rv = sy-tabix.
  ENDMETHOD.
ENDCLASS.`, cnt: 0},
];

testRule(tests, SyTabixAfterRead);

describe("Rule: sy_tabix_after_read, message and position", () => {
  it("reports the statement that reads sy-tabix", async () => {
    const abap = `READ TABLE lt_rows WITH KEY id = 1 TRANSPORTING NO FIELDS.
WRITE 'a'.
lv_index = sy-tabix.`;
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    const issues = new SyTabixAfterRead().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getStart().getRow()).to.equal(3);
    expect(issues[0].getMessage()).to.contain("sy-tabix read after READ TABLE without a sy-subrc check");
  });
});

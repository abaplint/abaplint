import {expect} from "chai";
import {TableExpressionAfterSplit} from "../../src/rules";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {testRule} from "./_utils";

function form(body: string): string {
  return `FORM foo USING iv_text TYPE string.
  DATA lv_x TYPE string.
${body}
ENDFORM.`;
}

const split = `
  SPLIT iv_text AT ';' INTO TABLE DATA(lt_parts).`;

const tests = [
  {abap: `parser error`, cnt: 0},

  // reported
  {abap: form(split + `
  lv_x = lt_parts[ 1 ].`), cnt: 1},
  {abap: form(split + `
  lv_x = lt_parts[ lines( lt_parts ) ].`), cnt: 1},
  {abap: form(split + `
  lv_x = lt_parts[ lines(  lt_parts  ) ].`), cnt: 1},
  {abap: form(split + `
  SPLIT lt_parts[ 1 ] AT ',' INTO TABLE DATA(lt_cols).`), cnt: 1},
  {abap: form(`
  DATA lt_parts TYPE string_table.
  SPLIT iv_text AT ';' INTO TABLE lt_parts.
  lv_x = lt_parts[ 2 ].`), cnt: 1},
  {abap: form(split + `
  lv_x = to_upper( lt_parts[ 1 ] ).`), cnt: 1},
  {abap: form(split + `
  lv_x = lt_parts[ 1 ].
  lv_x = lt_parts[ 2 ].`), cnt: 1},
  {abap: form(split + `
  IF iv_text = 'A'.
    lv_x = lt_parts[ 1 ].
  ENDIF.`), cnt: 1},
  {abap: form(split + `
  TRY.
      lv_x = lt_parts[ 1 ].
    CATCH cx_sy_conversion_no_number.
  ENDTRY.`), cnt: 1},
  {abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING iv_text TYPE string RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    SPLIT iv_text AT '.' INTO TABLE DATA(lt_parts).
    rv = lt_parts[ lines( lt_parts ) ].
  ENDMETHOD.
ENDCLASS.`, cnt: 1},

  // not reported, no SPLIT or not a numeric index
  {abap: form(`
  DATA lt_parts TYPE string_table.
  lv_x = lt_parts[ 1 ].`), cnt: 0},
  {abap: form(split + `
  DATA(lv_i) = 1.
  lv_x = lt_parts[ lv_i ].`), cnt: 0},
  {abap: form(split + `
  lv_x = lt_parts[ table_line = 'A' ].`), cnt: 0},
  {abap: form(split + `
  lv_x = lt_parts[ 0 ].`), cnt: 0},
  {abap: form(split + `
  SPLIT iv_text AT ',' INTO TABLE DATA(lt_other).
  lv_x = lt_parts[ lines( lt_other ) ].`), cnt: 0},
  {abap: form(`
  SPLIT iv_text AT ';' INTO lv_x DATA(lv_y).
  DATA(lt_parts) = VALUE string_table( ( lv_x ) ).
  lv_x = lt_parts[ 1 ].`), cnt: 0},

  // not reported, the expression handles a missing line
  {abap: form(split + `
  lv_x = VALUE #( lt_parts[ 1 ] OPTIONAL ).`), cnt: 0},
  {abap: form(split + `
  lv_x = VALUE #( lt_parts[ 1 ] DEFAULT 'A' ).`), cnt: 0},
  {abap: form(split + `
  IF line_exists( lt_parts[ 1 ] ).
  ENDIF.`), cnt: 0},
  {abap: form(split + `
  DATA(lv_i) = line_index( lt_parts[ 1 ] ).`), cnt: 0},
  {abap: form(split + `
  ASSIGN lt_parts[ 1 ] TO FIELD-SYMBOL(<lv_part>).`), cnt: 0},
  {abap: form(split + `
  lv_x = COND #( WHEN lt_parts IS NOT INITIAL THEN lt_parts[ 1 ] ).`), cnt: 0},

  // not reported, TRY
  {abap: form(split + `
  TRY.
      lv_x = lt_parts[ 1 ].
    CATCH cx_sy_itab_line_not_found.
  ENDTRY.`), cnt: 0},
  {abap: form(split + `
  TRY.
      lv_x = lt_parts[ 1 ].
    CATCH cx_sy_conversion_no_number cx_sy_itab_error.
  ENDTRY.`), cnt: 0},
  {abap: form(split + `
  TRY.
      lv_x = lt_parts[ 1 ].
    CATCH cx_dynamic_check.
  ENDTRY.`), cnt: 0},
  {abap: form(`
  TRY.
      SPLIT iv_text AT ';' INTO TABLE DATA(lt_parts).
      IF iv_text = 'A'.
        lv_x = lt_parts[ 1 ].
      ENDIF.
    CATCH cx_root.
  ENDTRY.`), cnt: 0},

  // not reported, guards
  {abap: form(split + `
  IF lt_parts IS NOT INITIAL.
    lv_x = lt_parts[ 1 ].
  ENDIF.`), cnt: 0},
  {abap: form(split + `
  IF lt_parts IS INITIAL.
    RETURN.
  ENDIF.
  lv_x = lt_parts[ 1 ].`), cnt: 0},
  {abap: form(split + `
  IF lines( lt_parts ) > 0.
    lv_x = lt_parts[ 1 ].
  ENDIF.`), cnt: 0},
  {abap: form(split + `
  CHECK lt_parts IS NOT INITIAL.
  lv_x = lt_parts[ 1 ].`), cnt: 0},
  {abap: form(split + `
  IF line_exists( lt_parts[ 1 ] ).
    lv_x = lt_parts[ 1 ].
  ENDIF.`), cnt: 0},
  {abap: form(split + `
  IF lt_parts IS INITIAL.
  ELSE.
    lv_x = lt_parts[ 1 ].
  ENDIF.`), cnt: 0},
  {abap: form(split + `
  LOOP AT lt_parts INTO DATA(lv_part).
    lv_x = lt_parts[ 1 ].
  ENDLOOP.`), cnt: 0},
  {abap: form(split + `
  APPEND 'A' TO lt_parts.
  lv_x = lt_parts[ 1 ].`), cnt: 0},
  {abap: form(split + `
  INSERT \`A\` INTO lt_parts INDEX 1.
  lv_x = lt_parts[ 1 ].`), cnt: 0},

  // not reported, the SPLIT is in a block of its own
  {abap: form(`
  DATA lt_parts TYPE string_table.
  IF iv_text = 'A'.
    SPLIT iv_text AT ';' INTO TABLE lt_parts.
  ENDIF.
  lv_x = lt_parts[ 1 ].`), cnt: 0},

  // not reported, not a local variable
  {abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA mt_parts TYPE string_table.
    METHODS foo IMPORTING iv_text TYPE string RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    SPLIT iv_text AT '.' INTO TABLE mt_parts.
    rv = mt_parts[ 1 ].
  ENDMETHOD.
ENDCLASS.`, cnt: 0},
];

testRule(tests, TableExpressionAfterSplit);

describe("Rule: table_expression_after_split", () => {
  it("issue position at the table", () => {
    const abap = form(split + `
  lv_x = lt_parts[ 1 ].`);
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    const issues = new TableExpressionAfterSplit().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("lt_parts");
    expect(issues[0].getStart().getRow()).to.equal(5);
    expect(issues[0].getStart().getCol()).to.equal(10);
  });
});

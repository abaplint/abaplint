import {UnnecessaryContinue} from "../../src/rules";
import {testRule, testRuleFix} from "./_utils";

const tests = [
  {abap: "parser error", cnt: 0},
  {abap: "WRITE 'abc'.", cnt: 0},

  // the last statement of the loop body
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  WRITE ls_row.
  CONTINUE.
ENDLOOP.`, cnt: 1},
  {abap: `DO 3 TIMES.
  WRITE 'a'.
  CONTINUE.
ENDDO.`, cnt: 1},
  {abap: `WHILE lv_x < 3.
  lv_x = lv_x + 1.
  CONTINUE.
ENDWHILE.`, cnt: 1},
  {abap: `SELECT * FROM zfoo INTO @DATA(ls_foo).
  WRITE ls_foo-bar.
  CONTINUE.
ENDSELECT.`, cnt: 1},
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  CONTINUE.
ENDLOOP.`, cnt: 1},
  // a comment after it changes nothing
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  WRITE ls_row.
  CONTINUE.
  " next row
ENDLOOP.`, cnt: 1},

  // the end of a branch of an IF or CASE that ends the loop body
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  IF ls_row IS INITIAL.
    WRITE 'empty'.
    CONTINUE.
  ENDIF.
ENDLOOP.`, cnt: 1},
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  IF ls_row IS INITIAL.
    CONTINUE.
  ELSEIF ls_row = 'A'.
    CONTINUE.
  ELSE.
    WRITE ls_row.
    CONTINUE.
  ENDIF.
ENDLOOP.`, cnt: 3},
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  CASE ls_row.
    WHEN 'A'.
      CONTINUE.
    WHEN OTHERS.
      WRITE ls_row.
      CONTINUE.
  ENDCASE.
ENDLOOP.`, cnt: 2},
  {abap: `DO 3 TIMES.
  IF lv_x = 1.
    IF lv_y = 2.
      CONTINUE.
    ENDIF.
  ENDIF.
ENDDO.`, cnt: 1},

  // something runs after it
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  IF ls_row IS INITIAL.
    CONTINUE.
  ENDIF.
  WRITE ls_row.
ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  CONTINUE.
  WRITE ls_row.
ENDLOOP.`, cnt: 0},
  {abap: `DO 3 TIMES.
  IF lv_x = 1.
    IF lv_y = 2.
      CONTINUE.
    ENDIF.
    WRITE 'b'.
  ENDIF.
ENDDO.`, cnt: 0},
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  CASE ls_row.
    WHEN 'A'.
      CONTINUE.
  ENDCASE.
  WRITE ls_row.
ENDLOOP.`, cnt: 0},
  // the inner loop ends, the outer loop body goes on
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  DO 2 TIMES.
    CONTINUE.
  ENDDO.
  WRITE ls_row.
ENDLOOP.`, cnt: 1},
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  DO 2 TIMES.
    IF lv_x = 1.
      CONTINUE.
    ENDIF.
    WRITE 'c'.
  ENDDO.
  CONTINUE.
ENDLOOP.`, cnt: 1},
  // TRY is not followed
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  TRY.
      WRITE ls_row.
      CONTINUE.
    CATCH cx_root.
      CONTINUE.
  ENDTRY.
ENDLOOP.`, cnt: 0},
  // AT ... ENDAT is not followed
  {abap: `LOOP AT lt_rows INTO DATA(ls_row).
  AT FIRST.
    CONTINUE.
  ENDAT.
ENDLOOP.`, cnt: 0},
];

testRule(tests, UnnecessaryContinue);

const fixes = [
  {
    input: `LOOP AT lt_rows INTO DATA(ls_row).
  WRITE ls_row.
  CONTINUE.
ENDLOOP.`,
    output: `LOOP AT lt_rows INTO DATA(ls_row).
  WRITE ls_row.
  \nENDLOOP.`,
  },
];

testRuleFix(fixes, UnnecessaryContinue);

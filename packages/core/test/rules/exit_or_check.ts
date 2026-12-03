import {ExitOrCheck, ExitOrCheckConf} from "../../src/rules/exit_or_check";
import {testRule, testRuleFix} from "./_utils";

const tests = [
  {abap: `LOOP AT lt_usr02 INTO ls_usr02.
            EXIT.
          ENDLOOP.`, cnt: 0},
  {abap: `loop at screen.
          if screen-name = 'P_USNAM'.
            p_usnam = sy-uname.
            screen-input = '0'.
            modify screen.
            exit.
          endif.
        endloop.`, cnt: 0},
  {abap: "EXIT.", cnt: 1, fix: true},
  {abap: "CHECK foo = bar.", cnt: 1, fix: true},
  {abap: "check foo = bar.", cnt: 1, fix: true},
  {abap: "ChecK foo = bar.", cnt: 1, fix: true},
  {abap: `SELECT kunnr INTO lv_kunnr FROM kna1.
            CHECK sy-dbcnt > is_paging-skip.
          ENDSELECT.`, cnt: 0},
  // all loop structures, and an ENDLOOP of an extract LOOP does not end the enclosing DO
  {abap: `LOOP.
            EXIT.
          ENDLOOP.`, cnt: 0},
  {abap: `PROVIDE FIELDS * FROM itab1 INTO wa1 VALID flag1 BOUNDS lower AND upper BETWEEN 1 AND 9.
            EXIT.
          ENDPROVIDE.`, cnt: 0},
  {abap: `WITH +tmp AS ( SELECT carrid FROM scarr )
            SELECT * FROM +tmp INTO @DATA(row).
            CHECK row-carrid = 'AA'.
          ENDWITH.`, cnt: 0},
  {abap: `DO 3 TIMES.
            LOOP.
              EXIT.
            ENDLOOP.
            EXIT.
          ENDDO.`, cnt: 0},
  {abap: `DO 3 TIMES.
          ENDDO.
          EXIT.`, cnt: 1},
];

testRule(tests, ExitOrCheck);

const tests2 = [
  {abap: `LOOP AT lt_usr02 INTO ls_usr02.
            EXIT.
          ENDLOOP.`, cnt: 0},
  {abap: "EXIT.", cnt: 0},
  {abap: "CHECK foo = bar.", cnt: 0},
  {abap: `SELECT kunnr INTO lv_kunnr FROM kna1.
            CHECK sy-dbcnt > is_paging-skip.
          ENDSELECT.`, cnt: 0},
];

const config2 = new ExitOrCheckConf();
config2.allowCheck = true;
config2.allowExit = true;
testRule(tests2, ExitOrCheck, config2);

const fixes = [
  {input: "EXIT.", output: "RETURN."},
  {input: "CHECK foo = bar.", output: `IF NOT foo = bar.\n  RETURN.\nENDIF.`},
  {input: "  CHECK sy-subrc = 0.", output: `  IF NOT sy-subrc = 0.\n  RETURN.\nENDIF.`},
];

testRuleFix(fixes, ExitOrCheck);
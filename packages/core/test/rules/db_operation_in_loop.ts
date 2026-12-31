import {DbOperationInLoop} from "../../src/rules";
import {testRule} from "./_utils";

const tests = [
  {abap: "WRITE: / 'abc'.", cnt: 0},
  {abap: "parser error", cnt: 0},
  {abap: `DO 2 times.
    select * from bar into table @data(sdfds).
  enddo.`, cnt: 1},
  {abap: `WHILE 1 = 2.
    insert tab from table lt_tab.
  endwhile.`, cnt: 1},
  {abap: `LOOP AT lt_tab INTO ls_tab.
    SELECT * FROM bar INTO TABLE @DATA(res). "#EC CI_SEL_NESTED
  ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_tab INTO ls_tab.
    SELECT * FROM bar INTO TABLE @DATA(res). "#ec ci_srofc_nested
  ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_tab INTO ls_tab.
    SELECT * FROM bar "#EC CI_SEL_NESTED
      INTO TABLE @DATA(res).
  ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_tab INTO ls_tab.
    SELECT * FROM bar INTO @DATA(res). "#EC CI_SEL_NESTED
    ENDSELECT.
  ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_tab INTO ls_tab.
    INSERT bar FROM ls_bar. "#EC CI_IMUD_NESTED
  ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_tab INTO ls_tab.
    UPDATE bar SET a = 2 WHERE b = 2. "#EC CI_IMUD_NESTED
  ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_tab INTO ls_tab.
    MODIFY bar FROM TABLE lt_bar. "#EC CI_IMUD_NESTED
  ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_tab INTO ls_tab.
    DELETE FROM bar WHERE b = 2. "#EC CI_IMUD_NESTED
  ENDLOOP.`, cnt: 0},
  {abap: `LOOP AT lt_tab INTO ls_tab.
    INSERT bar FROM ls_bar. "#EC CI_SEL_NESTED
  ENDLOOP.`, cnt: 1},
  {abap: `LOOP AT lt_tab INTO ls_tab.
    SELECT * FROM bar INTO TABLE @DATA(res). "#EC CI_IMUD_NESTED
  ENDLOOP.`, cnt: 1},
  {abap: `LOOP AT lt_tab INTO ls_tab.
    SELECT * FROM bar INTO TABLE @DATA(res). "#EC CI_SEL_NESTED
    SELECT * FROM foo INTO TABLE @DATA(res2).
  ENDLOOP.`, cnt: 1},
  {abap: `LOOP AT lt_tab INTO ls_tab.
    SELECT * FROM bar INTO TABLE @DATA(res). "#EC CI_SEL_NESTED
    INSERT bar FROM ls_bar.
  ENDLOOP.`, cnt: 1},
  {abap: `LOOP AT lt_tab INTO ls_tab.
    " "#EC CI_SEL_NESTED
    SELECT * FROM bar INTO TABLE @DATA(res).
  ENDLOOP.`, cnt: 1},
];

testRule(tests, DbOperationInLoop);

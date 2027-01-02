import {PreferIsBound} from "../../src/rules";
import {testRule, testRuleFix} from "./_utils";

const cls = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA mo_ref TYPE REF TO lcl.
    CLASS-METHODS get RETURNING VALUE(ro_ref) TYPE REF TO lcl.
    CLASS-METHODS count RETURNING VALUE(rv_count) TYPE i.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD count.
  ENDMETHOD.
  METHOD run.
    IF me->mo_ref IS INITIAL.
    ENDIF.
  ENDMETHOD.
ENDCLASS.
`;

const tests = [
  {abap: "parser error.", cnt: 0},

  {abap: `DATA ref TYPE REF TO object.
IF ref IS INITIAL.
ENDIF.`, cnt: 1},
  {abap: `DATA ref TYPE REF TO object.
IF ref IS NOT INITIAL.
ENDIF.`, cnt: 1},
  {abap: `INTERFACE lif.
ENDINTERFACE.
DATA ref TYPE REF TO lif.
IF NOT ref IS INITIAL.
ENDIF.`, cnt: 1},
  // the attribute in the class
  {abap: cls, cnt: 1},
  {abap: cls + `DATA ref TYPE REF TO lcl.
IF ref->mo_ref IS INITIAL OR ref IS INITIAL.
ENDIF.`, cnt: 3},
  {abap: cls + `IF lcl=>get( ) IS INITIAL.
ENDIF.`, cnt: 2},
  {abap: `TYPES: BEGIN OF ty_row,
         ref TYPE REF TO object,
       END OF ty_row.
DATA rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
FIELD-SYMBOLS <row> LIKE LINE OF rows.
LOOP AT rows ASSIGNING <row>.
  IF <row>-ref IS INITIAL.
  ENDIF.
ENDLOOP.`, cnt: 1},
  {abap: `DATA ref TYPE REF TO object.
DATA(text) = COND string( WHEN ref IS INITIAL THEN 'A' ELSE 'B' ).`, cnt: 1},
  {abap: `DATA ref TYPE REF TO object.
ASSERT ref IS NOT INITIAL.`, cnt: 1},

  // the condition over several lines, and inside a macro
  {abap: `DATA ref TYPE REF TO object.
IF ref IS NOT "comment
    INITIAL.
ENDIF.`, cnt: 1, fix: false},
  {abap: `DATA ref TYPE REF TO object.
DEFINE _check.
  IF &1 IS INITIAL.
  ENDIF.
END-OF-DEFINITION.
_check ref.`, cnt: 1, fix: false},

  // already IS BOUND
  {abap: `DATA ref TYPE REF TO object.
IF ref IS BOUND OR ref IS NOT BOUND.
ENDIF.`, cnt: 0},
  // not references
  {abap: `DATA int TYPE i.
IF int IS INITIAL OR int IS NOT INITIAL.
ENDIF.`, cnt: 0},
  {abap: cls + `IF lcl=>count( ) IS INITIAL.
ENDIF.`, cnt: 1},
  {abap: `DATA refs TYPE STANDARD TABLE OF REF TO object WITH DEFAULT KEY.
IF refs IS INITIAL.
ENDIF.`, cnt: 0},
  // not equivalent for data references
  {abap: `DATA ref TYPE REF TO data.
IF ref IS INITIAL.
ENDIF.`, cnt: 0},
  {abap: `DATA ref TYPE REF TO i.
IF ref IS NOT INITIAL.
ENDIF.`, cnt: 0},
  // unknown type
  {abap: `DATA ref TYPE REF TO zcl_not_found.
IF ref IS INITIAL.
ENDIF.`, cnt: 0},
];

testRule(tests, PreferIsBound);

const fixes = [
  {
    input: `DATA ref TYPE REF TO object.
IF ref IS INITIAL.
ENDIF.`,
    output: `DATA ref TYPE REF TO object.
IF ref IS NOT BOUND.
ENDIF.`,
  },
  {
    input: `DATA ref TYPE REF TO object.
IF ref IS NOT INITIAL.
ENDIF.`,
    output: `DATA ref TYPE REF TO object.
IF ref IS BOUND.
ENDIF.`,
  },
  {
    input: `DATA ref TYPE REF TO object.
IF NOT ref IS INITIAL.
ENDIF.`,
    output: `DATA ref TYPE REF TO object.
IF NOT ref IS NOT BOUND.
ENDIF.`,
  },
];

testRuleFix(fixes, PreferIsBound);

import {FunctionalWriting} from "../../src/rules/functional_writing";
import {testRule, testRuleFix} from "./_utils";

const tests = [
  {abap: "CALL METHOD: foo=>bar, foo=>baz.", cnt: 2, fix: false},
  {abap: 'CALL METHOD " keep this comment\n  foo=>bar.', cnt: 1, fix: false},
  {abap: "CALL METHOD foo=>bar PARAMETER-TABLE params.", cnt: 1, fix: false},
  {abap: "CALL METHOD zcl_class=>method( ).", cnt: 1},
  {abap: "CALL METHOD (lv_class_name)=>jump.", cnt: 0},
  {abap: "CALL METHOD mo_plugin->('SET_FILES').", cnt: 0},
  {abap: "CALL METHOD (method_name) PARAMETER-TABLE parameters.", cnt: 0},
  {
    abap: `CLASS ZCL_NOT_AN_EXCEPTION IMPLEMENTATION.
            method CONSTRUCTOR.
              CALL METHOD SUPER->CONSTRUCTOR
                EXPORTING
                  TEXTID = TEXTID
                  PREVIOUS = PREVIOUS.
            endmethod.
          ENDCLASS.`, cnt: 1,
  },
  {
    abap: `CALL METHOD lo_http_utility->decode_base64
EXPORTING
  encoded = request->get_inner_rest_request( )->get_header_field( iv_name = 'Password' ).`, cnt: 1,
  },
  {
    abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo
      RETURNING
        VALUE(sdf) TYPE i
      EXCEPTIONS
        sdfds.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  CALL METHOD lcl=>foo
    RECEIVING
      sdf   = DATA(sdf)
    EXCEPTIONS
      sdfds = 1.`, cnt: 1,
  },
];

testRule(tests, FunctionalWriting);

const fixTests = [
  {
    input: `  CALL METHOD me->obj->copy
    EXPORTING
      source = 1 " amount in cents
* keep this comment
    CHANGING
      target = amount.`,
    output: `  me->obj->copy(
    EXPORTING
      source = 1 " amount in cents
* keep this comment
    CHANGING
      target = amount ).`,
  },
  {
    input: `CALL METHOD foo=>bar(
  " keep the parameter layout
  iv_param = 'abc' ).`,
    output: `foo=>bar(
  " keep the parameter layout
  iv_param = 'abc' ).`,
  },
  {
    input: "CALL METHOD foo=>bar EXPORTING iv_param = 'abc' ##NO_TEXT.",
    output: "foo=>bar( EXPORTING iv_param = 'abc' ) ##NO_TEXT.",
  },
  {input: "CALL METHOD foo=>bar( ).", output: "foo=>bar( )."},
  {input: "CALL METHOD foo=>bar.", output: "foo=>bar( )."},
  {
    input: `CALL METHOD foo=>bar( EXPORTING iv_param = '1' CHANGING cv_param = lt_foo ).`,
    output: `foo=>bar( EXPORTING iv_param = '1' CHANGING cv_param = lt_foo ).`,
  },
  {
    input: `CALL METHOD foo=>bar EXPORTING iv_param = '1' CHANGING cv_param = lt_foo.`,
    output: `foo=>bar( EXPORTING iv_param = '1' CHANGING cv_param = lt_foo ).`,
  },

];
testRuleFix(fixTests, FunctionalWriting);
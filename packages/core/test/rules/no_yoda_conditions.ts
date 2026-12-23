import {NoYodaConditions, NoYodaConditionsConf} from "../../src/rules";
import {testRule} from "./_utils";

const tests = [
  {abap: "CALL TRANSACTION 'ZFOO' WITH AUTHORITY-CHECK.", cnt: 0},
  {abap: "sdfdsfds", cnt: 0},
  {abap: "IF a = method( ). ENDIF.", cnt: 1},
  {abap: "IF 0 <> SY-SUBRC. endif.", cnt: 1},
  {abap: "IF SY-SUBRC <> 0. endif.", cnt: 0},
  {abap: "if 2 = 2 + bar. endif.", cnt: 1},
  {abap: "IF abap_false = is_preserved( lv_css_path ). endif.", cnt: 1},
  {abap: "IF is_preserved( lv_css_path ) = abap_false. endif.", cnt: 0},
  {abap: "IF iv_branch_name CP zif_abapgit_definitions=>c_git_branch-heads. ENDIF.", cnt: 0},
  {abap: "IF iv_title CN ' _0'. ENDIF.", cnt: 0},
  {abap: "IF 'sdf' CS '*' && 'sdf'. ENDIF.", cnt: 0},
  {abap: "IF 'sdf' CS method( ). ENDIF.", cnt: 0},
  {abap: "IF 1 = 2.", cnt: 0},
  {abap: "DATA(error_flag) = xsdbool( abap_false = stru-is_valid ).", cnt: 1},
  {abap: "DATA(error_flag) = xsdbool( stru-is_valid = abap_false ).", cnt: 0},
  {abap: "IF ABAP_TRUE = foo. ENDIF.", cnt: 1},
  {abap: "IF abap_undefined <> foo. ENDIF.", cnt: 1},
  {abap: "IF abap_true = abap_false. ENDIF.", cnt: 0},
  {abap: "IF 'X' = abap_true. ENDIF.", cnt: 0},
  {abap: "IF abap_true = 'X'. ENDIF.", cnt: 0},
  {abap: "IF foo = bar. ENDIF.", cnt: 0},
];

testRule(tests, NoYodaConditions);

const onlyConstants = new NoYodaConditionsConf();
onlyConstants.onlyConstants = true;

const tests2 = [
  {abap: "IF a = method( ). ENDIF.", cnt: 0},
  {abap: "IF 0 <> SY-SUBRC. endif.", cnt: 1},
  {abap: "IF var = cl_test=>meth( ). ENDIF.", cnt: 0},
  {abap: "IF var = var2 + 1. ENDIF.", cnt: 0},
  {abap: "IF 1 = 2. ENDIF.", cnt: 0},
  {abap: "IF abap_false = stru-is_valid. ENDIF.", cnt: 1},
  {abap: "IF stru-is_valid = abap_false. ENDIF.", cnt: 0},
  {abap: "IF abap_true = abap_false. ENDIF.", cnt: 0},
  {abap: "IF 'X' = abap_true. ENDIF.", cnt: 0},
  {abap: "IF abap_true = 'X'. ENDIF.", cnt: 0},
];

testRule(tests2, NoYodaConditions, onlyConstants);
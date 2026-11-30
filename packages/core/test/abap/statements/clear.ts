import {statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  "CLEAR foobar.",
  "CLEAR cg_value+sy-fdpos.",
  "CLEAR fontx-color WITH 'X'.",
  "CLEAR me->zif_foo~field.",
  "clear ld_data_changes with abap_true in character mode.",
  "CLEAR ct_source[].",
  "clear borderx with 'X'.",
  "CLEAR value+l_pos(*).",
  "CLEAR <l_byte> WITH byte IN BYTE MODE.",
  "CLEAR $foo$.",
  "CLEAR foo WITH NULL.",
  "CLEAR foo WITH null IN CHARACTER MODE.",
  "CLEAR foo WITH null+0(1).",
  "CLEAR foo WITH null-bar.",
];

statementType(tests, "CLEAR", Statements.Clear);
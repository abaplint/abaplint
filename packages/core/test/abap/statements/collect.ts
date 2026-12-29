import {statementExpectFail, statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  "COLLECT WA_VBBE INTO IT_VBBE.",
  "COLLECT users.",
  "collect foo into bar-moo assigning field-symbol(<foo>).",
  "COLLECT wa INTO itab REFERENCE INTO ref.",
  "COLLECT wa INTO itab REFERENCE INTO DATA(ref).",
  "COLLECT wa INTO itab ASSIGNING <fs> CASTING.",
];

statementType(tests, "COLLECT", Statements.Collect);

statementExpectFail([
  "COLLECT wa INTO itab ASSIGNING <fs> ELSE UNASSIGN.",
], "COLLECT");

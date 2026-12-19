import {statementExpectFail, statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  "SUBTRACT foo FROM bar.",
  "SUBTRACT c(2) FROM i.",
];

statementType(tests, "SUBTRACT", Statements.Subtract);

// the operand is a data object, not an expression or a method call
const fail = [
  "SUBTRACT i + 1 FROM i.",
  "SUBTRACT lcl=>get( ) FROM i.",
  "SUBTRACT - 1 FROM i.",
];

statementExpectFail(fail, "SUBTRACT");

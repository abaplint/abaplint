import {statementExpectFail, statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  "MULTIPLY i BY 2.",
  "MULTIPLY i BY struc-field.",
  "MULTIPLY i BY ref->*.",
];

statementType(tests, "MULTIPLY", Statements.Multiply);

// the operand is a data object, not an expression or a method call
const fail = [
  "MULTIPLY i BY i + 1.",
  "MULTIPLY i BY lcl=>get( ).",
  "MULTIPLY i BY - 1.",
];

statementExpectFail(fail, "MULTIPLY");

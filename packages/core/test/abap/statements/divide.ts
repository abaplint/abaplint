import {statementExpectFail, statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  "DIVIDE i BY 2.",
  "DIVIDE i BY struc-field.",
  "DIVIDE i BY ref->*.",
];

statementType(tests, "DIVIDE", Statements.Divide);

// the operand is a data object, not an expression or a method call
const fail = [
  "DIVIDE i BY i + 1.",
  "DIVIDE i BY lcl=>get( ).",
  "DIVIDE i BY - 1.",
];

statementExpectFail(fail, "DIVIDE");

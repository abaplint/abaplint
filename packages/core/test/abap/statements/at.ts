import {statementExpectFail, statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  "AT NEW field.",
  "AT END OF field.",
  "AT NEW (ls_foo-field).",
  "AT END OF (ls_foo-field).",
  "AT NEW <foo>.",
  "AT END OF <bar>.",
  "AT group.",
  "AT END OF field(10).",
  "AT NEW field+4(2).",
  `AT %FG01.`,
  "AT op-raster.",
];

statementType(tests, "AT", Statements.At);

// these are other statements, not field groups
statementType(["AT LINE-SELECTION."], "AT LINE-SELECTION", Statements.AtLineSelection);
statementType(["AT USER-COMMAND."], "AT USER-COMMAND", Statements.AtUserCommand);
statementType(["AT SELECTION-SCREEN."], "AT SELECTION-SCREEN", Statements.AtSelectionScreen);

statementExpectFail([
  "AT op-.",
  "AT op-raster-.",
  "AT op - raster.",
], "AT");
import {statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  "include type t_type.",
  "INCLUDE STRUCTURE zfoo.",
  "INCLUDE STRUCTURE foo-bar.",
  "INCLUDE STRUCTURE zcl_foo=>bar-moo.",
  "INCLUDE STRUCTURE foo->bar.",
  "INCLUDE STRUCTURE foo->*.",
  "INCLUDE STRUCTURE <foo>-bar AS moo RENAMING WITH SUFFIX _s.",
  "INCLUDE STRUCTURE /foo/bar.",
  "include type t_type as something.",
  "INCLUDE TYPE foo AS bar RENAMING WITH SUFFIX 1.",
];

statementType(tests, "INCLUDE TYPE", Statements.IncludeType);
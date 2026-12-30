import {statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  "TYPES BEGIN OF ENUM name STRUCTURE name2 BASE TYPE char01.",
  "TYPES BEGIN OF ENUM name BASE TYPE lcl=>ty.",
  "TYPES BEGIN OF ENUM name BASE TYPE lcl=>lif~ty.",
  "TYPES BEGIN OF ENUM name BASE TYPE lcl=>ty_row-n-g.",
  "TYPES BEGIN OF ENUM name BASE TYPE ty_row-f.",
  "TYPES BEGIN OF ENUM name BASE TYPE sy-index.",
  "TYPES BEGIN OF ENUM name STRUCTURE name2 BASE TYPE lif=>ty.",
  "TYPES BEGIN OF ENUM name BASE TYPE /foo/bar.",
];

statementType(tests, "TYPE BEGIN ENUM", Statements.TypeEnumBegin);
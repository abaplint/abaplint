import {statementExpectFail, statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  "add 2 to lv_foo.",
  "add 2 to\n lv_foo.",
  "add 2 to\r\n lv_foo.",
  "add zcl_class=>c_diagonal to lo_foo->mode.",
  "ADD sdf-dsf THEN sdf-dsf UNTIL sdf-dsf GIVING sdf-sdf.",
  `ADD sdfsd THEN sdfsd UNTIL sdfsd TO sdfds.`,
  `ADD foo THEN foo UNTIL foo GIVING foo ACCORDING TO foo.`,
  `ADD <ledger>-tsl01 THEN <ledger>-tsl02 UNTIL <ledger>-tsl16
    ACCORDING TO lo=>pos
    GIVING gs-vas.`,
  `ADD s-wkg001 FROM 1 TO 3 GIVING r.`,
  `ADD s-wkg001 FROM p_from TO p_to GIVING r.`,
  `ADD ls_cosp-wkg001 FROM lv_from
    TO lv_to
    GIVING lv_sum.`,
  `ADD row-a THEN row-b UNTIL row-c TO i RANGE row.`,
  `ADD row-a THEN row-b UNTIL row-c GIVING i RANGE row.`,
  `ADD -1 TO i.`,
  `ADD '2' TO i.`,
  `ADD ref->* TO i.`,
  `ADD c+1(2) TO i.`,
  `ADD <fs> TO i.`,
  `ADD text-001 TO i.`,
];

statementType(tests, "ADD", Statements.Add);

// the operand is a data object, not an expression or a method call
const fail = [
  `ADD i + 1 TO i.`,
  `ADD - i TO i.`,
  `ADD ( i ) TO i.`,
  `ADD abs( i ) TO i.`,
  `ADD bit-set( 1 ) TO i.`,
  `ADD lcl=>get( ) TO i.`,
  `ADD CONV i( c ) TO i.`,
  `ADD |1| TO i.`,
  `ADD c && c TO i.`,
  `ADD BIT-NOT x TO i.`,
  `ADD - 1 TO i.`,
];

statementExpectFail(fail, "ADD");

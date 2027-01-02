import {statementExpectFail, statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

// CORRESPONDING with a lookup table, components of nested structures as key components
statementType([
  `t = CORRESPONDING #( t FROM w USING s-a = k ).`,
  `t = CORRESPONDING #( t FROM w USING s-a = s-b ).`,
  `t = CORRESPONDING #( t FROM w USING s-a = k s-b = k ).`,
  `t = CORRESPONDING #( t FROM w USING k = s-a s-sub-b = k ).`,
  `t = CORRESPONDING #( t FROM w USING KEY sk s-a = k s-b = s-b ).`,
  `t = CORRESPONDING #( t FROM w USING s-a = k MAPPING n = n EXCEPT k ).`,
], "CORRESPONDING lookup table, nested key component", Statements.Move);

statementExpectFail([
  `t = CORRESPONDING #( t FROM w USING s->a = k ).`,
  `t = CORRESPONDING #( t FROM w USING s-a(1) = k ).`,
  `t = CORRESPONDING #( t FROM w USING s- = k ).`,
  `t = CORRESPONDING #( t FROM w USING s-a ).`,
  `t = CORRESPONDING #( t MAPPING s-a = k ).`,
], "CORRESPONDING lookup table, nested key component");

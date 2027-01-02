import {statementExpectFail, statementType, statementVersion} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release} from "../../../src/version";

// CORRESPONDING with a lookup table, DISCARDING DUPLICATES is directly behind the first table
statementType([
  `t = CORRESPONDING #( t DISCARDING DUPLICATES FROM w USING k = k ).`,
  `t = CORRESPONDING #( t DISCARDING DUPLICATES FROM w USING KEY sk k = k ).`,
  `t = CORRESPONDING #( t DISCARDING DUPLICATES FROM w USING k = k MAPPING n = n ).`,
  `t = CORRESPONDING #( t DISCARDING DUPLICATES FROM w USING k = k EXCEPT n ).`,
  `t = CORRESPONDING #( t DISCARDING DUPLICATES FROM w USING k = k MAPPING n = n EXCEPT k ).`,
  `t = CORRESPONDING #( EXACT t DISCARDING DUPLICATES FROM w USING k = k ).`,
  `t = CORRESPONDING #( t DISCARDING DUPLICATES MAPPING n = n EXCEPT k ).`,
], "CORRESPONDING lookup table, DISCARDING DUPLICATES", Statements.Move);

statementExpectFail([
  `t = CORRESPONDING #( t FROM w USING k = k DISCARDING DUPLICATES ).`,
  `t = CORRESPONDING #( t FROM w DISCARDING DUPLICATES USING k = k ).`,
  `t = CORRESPONDING #( t DISCARDING DUPLICATES FROM w USING k = k DISCARDING DUPLICATES ).`,
  `t = CORRESPONDING #( t DISCARDING DUPLICATES FROM w ).`,
], "CORRESPONDING lookup table, DISCARDING DUPLICATES");

statementVersion([
  {abap: `t = CORRESPONDING #( t DISCARDING DUPLICATES FROM w USING k = k ).`, rel: Release.v751},
], "CORRESPONDING lookup table, DISCARDING DUPLICATES", Statements.Move);

import {ABAPRelease, Release} from "../../../src/version";
import {getPreviousRelease, statementVersionFail, statementVersionOk} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

// newer syntax which is also supported by open-abap, "rel" is the SAP release introducing it
const tests: {description: string, type: any, rel: ABAPRelease, abap: string[]}[] = [
  {description: "SQL IS INITIAL", type: Statements.Select, rel: Release.v753, abap: [
    `SELECT id FROM zorder WHERE status IS INITIAL INTO TABLE @DATA(lt_a).`,
    `SELECT a~id FROM zorder AS a INNER JOIN zstatus AS b ON b~status = a~status WHERE b~descr IS NOT INITIAL INTO TABLE @DATA(lt_b).`,
  ]},
  {description: "SQL expressions as aggregate arguments", type: Statements.Select, rel: Release.v740sp08, abap: [
    `SELECT status, SUM( CASE WHEN qty1 = 1 THEN 1 ELSE 0 END ) AS cnt FROM zorder GROUP BY status INTO TABLE @DATA(lt_a).`,
    `SELECT COUNT( CASE WHEN status = 'A' THEN 'A' END ) AS cnt FROM zorder INTO TABLE @DATA(lt_b).`,
    `SELECT status, SUM( qty1 + qty2 ) AS total FROM zorder GROUP BY status INTO TABLE @DATA(lt_c).`,
  ]},
  {description: "SQL path expressions", type: Statements.Select, rel: Release.v740sp05, abap: [
    `SELECT Id, \\_Status-Descr FROM ZI_Order WHERE \\_Status-Status = 'A' INTO TABLE @DATA(lt_a).`,
    `SELECT o~Id, o~\\_Status-Descr AS Descr FROM ZI_Order AS o INTO TABLE @DATA(lt_b).`,
    `SELECT Status FROM ZI_Order\\_Status AS s INTO TABLE @DATA(lt_d).`,
    // without @ and commas, so only the path is newer than the release below
    `SELECT Id \\_Status-Descr FROM ZI_Order INTO TABLE lt_a WHERE \\_Status-Status = 'A'.`,
    `SELECT o~\\_Status-Descr FROM ZI_Order AS o INTO TABLE lt_b.`,
    `SELECT Status FROM ZI_Order\\_Status AS s INTO TABLE lt_d.`,
  ]},
  {description: "SQL path expression in FIELDS", type: Statements.Select, rel: Release.v750, abap: [
    `SELECT SINGLE FROM ZI_Order FIELDS \\_Status-Descr WHERE Id = '1' INTO @DATA(lv_c).`,
  ]},
  {description: "SQL OFFSET", type: Statements.Select, rel: Release.v751, abap: [
    `SELECT id FROM zorder ORDER BY id INTO TABLE @DATA(lt_a) UP TO @lv_top ROWS OFFSET @lv_skip.`,
    `SELECT id FROM zorder ORDER BY id INTO TABLE @DATA(lt_b) OFFSET @lv_skip UP TO @lv_top ROWS.`,
  ]},
  {description: "SQL WITH PRIVILEGED ACCESS", type: Statements.Select, rel: Release.v752, abap: [
    `SELECT Id FROM ZI_Order WITH PRIVILEGED ACCESS WHERE Status = 'A' INTO TABLE @DATA(lt_a).`,
  ]},
  {description: "RAISE EXCEPTION USING MESSAGE", type: Statements.Raise, rel: Release.v752, abap: [
    `RAISE EXCEPTION TYPE lcx_error USING MESSAGE.`,
  ]},
  {description: "CORRESPONDING DISCARDING DUPLICATES", type: Statements.Move, rel: Release.v751, abap: [
    `DATA(lt_t) = CORRESPONDING tt_t( lt_s DISCARDING DUPLICATES MAPPING k = a ).`,
    `lt_t = CORRESPONDING #( lt_s MAPPING items = positions DISCARDING DUPLICATES ).`,
  ]},
  {description: "CORRESPONDING MAPPING DEFAULT", type: Statements.Move, rel: Release.v758, abap: [
    `lt_t = CORRESPONDING #( BASE ( lt_t ) lt_s MAPPING b = DEFAULT 'C' ).`,
    `lt_t = CORRESPONDING #( lt_s MAPPING b = a DEFAULT 'C' ).`,
  ]},
  {description: "SQL USING ALL CLIENTS", type: Statements.Select, rel: Release.v754, abap: [
    `SELECT * FROM zorder USING ALL CLIENTS WHERE status = 'A' INTO TABLE @DATA(lt_a).`,
  ]},
  {description: "WITH", type: Statements.With, rel: Release.v751, abap: [
    `WITH +a AS ( SELECT id, status FROM zorder WHERE qty1 > 0 ) SELECT id FROM +a WHERE status = 'A' INTO TABLE @DATA(lt_a).`,
    `WITH +a AS ( SELECT id FROM zorder ORDER BY id UP TO 5 ROWS OFFSET 2 ) SELECT id FROM +a INTO TABLE @DATA(lt_a).`,
  ]},
  {description: "ENDWITH", type: Statements.EndWith, rel: Release.v751, abap: [
    `ENDWITH.`,
  ]},
  {description: "METHODS FOR SCALAR FUNCTION", type: Statements.MethodDef, rel: Release.v758, abap: [
    `CLASS-METHODS calc FOR SCALAR FUNCTION zsf_calc.`,
  ]},
];

for (const t of tests) {
  const lower = getPreviousRelease(t.rel);
  statementVersionOk(t.abap.map(abap => ({abap, rel: Release["open-abap"]})), t.description + ", open-abap,", t.type);
  statementVersionOk(t.abap.map(abap => ({abap, rel: t.rel})), t.description + ", " + t.rel.name + ",", t.type);
  statementVersionFail(t.abap.map(abap => ({abap, rel: lower})), t.description + ", " + lower.name + ",");
}

// neighbouring additions which are not supported by open-abap
statementVersionFail([
  `SELECT \\_Status[ Status = 'A' ]-Descr FROM ZI_Order INTO TABLE @DATA(lt_a).`,
  `SELECT AVG( qty1 AS DEC( 10, 2 ) ) AS average FROM zorder INTO TABLE @DATA(lt_a).`,
  `SELECT * FROM zorder USING CLIENTS IN T000 INTO TABLE @DATA(lt_a).`,
  `SELECT Id FROM ZI_Order INTO TABLE @DATA(lt_a) PRIVILEGED ACCESS.`,
].map(abap => ({abap, rel: Release["open-abap"]})), "not in open-abap,");

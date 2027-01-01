import {Release, LanguageVersion} from "../../../src/version";
import {expect} from "chai";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {statementExpectFail, statementType, statementVersion, statementVersionFail, statementVersionOk} from "../_utils";


const tests = [
  "READ TABLE tt_fields ASSIGNING <ls_fbranch> WITH KEY tabname = 'TEXTL'.",
  "READ TABLE lt_lengths INDEX lines( lt_lengths ) INTO lv_length.",
  "READ TABLE lt_obj FROM lv_super TRANSPORTING NO FIELDS.",
  "READ TABLE lt_table WITH KEY foo-bar BINARY SEARCH.",
  "READ TABLE gt_stack ASSIGNING <ls_stack> INDEX 1.",
  "READ TABLE mt_map WITH TABLE KEY old = iv_id INTO ls_map.",
  "READ TABLE mt_assets TRANSPORTING NO FIELDS WITH KEY table_line = <ls_asset>-url.",
  "READ TABLE gt_objtype_map INTO ls_objtype_map WITH TABLE KEY obj_typ = is_item-obj_type.",
  "READ TABLE st_syntax ASSIGNING <ls_syntax> WITH KEY rulename = lv_rulename BINARY SEARCH.",
  "READ TABLE mt_stage WITH KEY file-path = iv_path file-filename = iv_filename ASSIGNING <ls_stage>.",
  "READ TABLE lt_foo INTO ls_foo INDEX sy-tfill TRANSPORTING row.",
  "READ TABLE lt_not_existing WITH KEY agr_name BINARY SEARCH TRANSPORTING NO FIELDS.",
  "READ TABLE lt_table ASSIGNING <ls_foo> CASTING INDEX lv_index.",
  "READ TABLE rt_data ASSIGNING FIELD-SYMBOL(<ls_data>) WITH KEY test = <ls_result>-test date = lv_date.",
  "READ TABLE it_filter WITH KEY obj_name = sdf TRANSPORTING NO FIELDS.",
  "READ TABLE lt_cross WITH KEY name = lv_name BINARY SEARCH TRANSPORTING NO FIELDS.",
  "READ TABLE lt_data WITH TABLE KEY k_fg COMPONENTS foo = bar TRANSPORTING NO FIELDS.",
  "READ TABLE lo_obj->methods WITH KEY name = ls_meta-meta-hand visi = cl_abap=>public TRANSPORTING NO FIELDS.",
  "READ TABLE entities REFERENCE INTO node WITH KEY name = iv_name.",
  "READ TABLE lt_table WITH KEY field = lv_value TRANSPORTING NO FIELDS BINARY SEARCH.",
  "READ TABLE lt_data WITH KEY <fs>.",
  "READ TABLE itab FROM line INTO line COMPARING col2.",
  "READ TABLE lt_tab WITH KEY <ls_foo>-name BINARY SEARCH TRANSPORTING NO FIELDS.",
  "READ TABLE lt_tab WITH KEY = foo-bar.",
  "READ TABLE <tab> WITH KEY (gc_field) = lv_field TRANSPORTING NO FIELDS.",
  "READ TABLE <tab> TRANSPORTING NO FIELDS WITH KEY (lv_key) COMPONENTS (lv_comp) = <lv_field>.",
  "READ TABLE data TRANSPORTING NO FIELDS WITH KEY line(6) = 'foo'.",
  "read table tab assigning <fs> binary search with key node->from = lv_from_.",
  "READ TABLE tab FROM ls_val USING KEY primary_key TRANSPORTING NO FIELDS.",
  "READ TABLE <tab> FROM <line> USING KEY (key) TRANSPORTING NO FIELDS.",
  "READ TABLE tab ASSIGNING <wa> with key path = iv_path.",
  "READ TABLE lt_tab INTO ls_tab INDEX sy-tabix + 1 USING KEY name.",
  "READ TABLE lt_tab INTO ls_tab INDEX lv_tabix COMPARING id.",
  "READ TABLE lt_tab INDEX l_index ASSIGNING <foo$bar>.",

  "READ TABLE lt_tab\n" +
  "  WITH KEY field1 = ls_foo-field1\n" +
  "  field2 = ls_foo-field2\n" +
  "  INTO ls_target\n" +
  "  COMPARING foo moo\n" +
  "  TRANSPORTING NO FIELDS.",

  "READ TABLE lt_tab FROM lv_line INTO lv_target COMPARING fields-field.",
  "read table <table> from <from> into <into> transporting (name).",
  "read table <table> index lv_line into <target> comparing (name) transporting (name).",
  `READ TABLE res INDEX sy-tabix COMPARING ranc name(4).`,
  `READ TABLE sdf WITH TABLE KEY division = fields-material/foo/bar INTO ls_res.`,

  `READ TABLE tab INDEX int COMPARING (var1) (var2) (var3).`,
  "READ TABLE itab INDEX 1 INTO wa COMPARING k+1(1).",
  "READ TABLE itab INDEX 1 INTO wa COMPARING o->v.",
  "READ TABLE itab INDEX 1 INTO wa COMPARING n o->c+1(2) TRANSPORTING n.",
  "READ TABLE itab INDEX 1 INTO wa COMPARING table_line->v o->lif~v s-o->struc-f o->tab[] d->* d->*-f.",
  "READ TABLE itab COMPARING into->v index->v n WITH KEY n = 1 INTO wa.",
  "READ TABLE itab INDEX 1 INTO wa TRANSPORTING k+1(2).",
  "READ TABLE itab INDEX 1 INTO wa COMPARING n TRANSPORTING m.",
  // components named like an addition
  "READ TABLE itab INDEX 1 INTO wa COMPARING !transporting.",
  "READ TABLE itab INDEX 1 INTO wa COMPARING !transporting n !transporting TRANSPORTING n.",
  "READ TABLE itab INDEX 1 INTO wa COMPARING transporting-a.",
  "READ TABLE itab INDEX 1 INTO wa COMPARING n transporting-a transporting+1(1) transporting(2) transporting->v transporting[] n.",
  "READ TABLE itab INDEX 1 INTO wa TRANSPORTING !into n !into.",
  "READ TABLE itab INDEX 1 INTO wa TRANSPORTING into-a.",
  "READ TABLE itab INDEX 1 INTO wa TRANSPORTING n into-a into+1(1) into(2) n.",
  "READ TABLE itab INDEX 1 INTO wa TRANSPORTING transporting.",
  "READ TABLE itab INDEX 1 COMPARING n INTO wa.",
  "READ TABLE itab INDEX 1 INTO wa COMPARING !into !assigning index from using with binary reference.",
  "READ TABLE itab INDEX 1 COMPARING into-a into+1(1) into(2) into->v into[] assigning-a INTO DATA(wa).",
];

statementType(tests, "READ TABLE", Statements.ReadTable);

describe("READ TABLE, COMPARING followed by the result", () => {
  for (const target of ["INTO wa", "INTO DATA(wa)", "ASSIGNING <fs>", "ASSIGNING FIELD-SYMBOL(<fs>)", "REFERENCE INTO r"]) {
    it(target, () => {
      const file = new MemoryFile("zfoo.prog.abap", `READ TABLE itab INDEX 1 COMPARING n k ${target}.`);
      const statement = (new Registry().addFile(file).parse().getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements()[0];
      expect(statement.findDirectExpression(Expressions.ReadTableTarget)?.concatTokens()).to.equal(target);
      expect(statement.findDirectExpressions(Expressions.FieldSub).map(f => f.concatTokens())).to.deep.equal(["n", "k"]);
    });
  }
});

describe("READ TABLE, COMPARING followed by TRANSPORTING", () => {
  it("TRANSPORTING is not a COMPARING field", () => {
    const file = new MemoryFile("zfoo.prog.abap", "READ TABLE itab INDEX 1 INTO wa COMPARING n TRANSPORTING m.");
    const statement = (new Registry().addFile(file).parse().getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements()[0];
    expect(statement.get()).to.be.instanceof(Statements.ReadTable);
    expect(statement.findDirectExpression(Expressions.TransportingFields)?.concatTokens()).to.equal("m");
  });
});


const versions = [
  {abap: "READ TABLE mo_repo->get_files_local( ) INTO ls_local_file WITH KEY file = is_file.", rel: Release.v740sp02},
  {abap: "READ TABLE itab INDEX 1 ASSIGNING <fs> ELSE UNASSIGN.", rel: Release.v757},
  {abap: "READ TABLE itab ASSIGNING <fs> ELSE UNASSIGN INDEX 1.", rel: Release.v757},
  {abap: "READ TABLE itab WITH KEY k = 1 ASSIGNING <fs> ELSE UNASSIGN.", rel: Release.v757},
  {abap: "READ TABLE itab ASSIGNING <fs> CASTING ELSE UNASSIGN INDEX 1.", rel: Release.v757},
  {abap: "READ TABLE t INTO w WHERE n > 1.", rel: Release.v816},
  {abap: "READ TABLE t INTO w USING KEY kn WHERE n = 2.", rel: Release.v816},
  {abap: "READ TABLE t USING KEY kn INTO w WHERE n = 2.", rel: Release.v816},
  {abap: "READ TABLE t ASSIGNING <w> WHERE k = 'b' AND n = 2.", rel: Release.v816},
  {abap: "READ TABLE t REFERENCE INTO DATA(r) WHERE n = 1.", rel: Release.v816},
  {abap: "READ TABLE t TRANSPORTING NO FIELDS WHERE k = 'a'.", rel: Release.v816},
  {abap: "READ TABLE t INTO w WHERE (cond).", rel: Release.v816},
];

statementVersion(versions, "READ TABLE", Statements.ReadTable);

const versionsOk = [
  {abap: `READ TABLE lt_tags TRANSPORTING NO FIELDS WITH TABLE KEY name_key
            COMPONENTS name = zcl_abapgit_git_tag=>add_tag_prefix( lv_new_tag_name ).`, rel: Release.v702},
];
statementVersionOk(versionsOk, "READ TABLE", Statements.ReadTable);

const versionsFail = [
  // https://github.com/abapGit/abapGit/issues/7413
  {abap: `READ TABLE lt_lcs WITH KEY key = lines( lt_lcs ) - 1 INTO temp15.`, rel: Release.v702},
];

statementVersionFail(versionsFail, "READ TABLE");

const fail = [
  "READ TABLE lt_objects INTO ls_object USING KEY sha WITH KEY sha1 = ls_remote-remote_sha1.",
  "READ TABLE itab ASSIGNING <fs> INDEX 1 ELSE UNASSIGN.",
  "READ TABLE itab INTO wa ELSE UNASSIGN.",
  // the result is expected in front of WHERE, and WHERE to end the statement
  "READ TABLE t WHERE n = 1.",
  "READ TABLE t WHERE n = 1 INTO w.",
  "READ TABLE t INTO w WHERE.",
  "READ TABLE t INTO w WHERE n = 1 USING KEY kn.",
  "READ TABLE t USING KEY kn INTO w USING KEY kn WHERE n = 1.",
  // not together with WHERE
  "READ TABLE t INTO w INDEX 1 WHERE n = 1.",
  "READ TABLE t INTO w FROM w WHERE n = 1.",
  "READ TABLE t INTO w WITH KEY n = 1 WHERE n = 1.",
  "READ TABLE t INTO w COMPARING k WHERE n = 1.",
  "READ TABLE t INDEX 1 INTO w COMPARING o->.",
  "READ TABLE t INDEX 1 INTO w COMPARING ->v.",
  "READ TABLE t INDEX 1 INTO w COMPARING o -> v.",
  "READ TABLE t INDEX 1 INTO w TRANSPORTING o->v.",
  // the addition instead of the first component
  "READ TABLE t INDEX 1 INTO w COMPARING transporting.",
  "READ TABLE t INDEX 1 INTO w COMPARING TRANSPORTING n.",
  "READ TABLE t INDEX 1 INTO w COMPARING TRANSPORTING NO FIELDS.",
  "READ TABLE t INDEX 1 INTO w COMPARING n transporting.",
  "READ TABLE t INDEX 1 INTO w TRANSPORTING into.",
  "READ TABLE t INDEX 1 INTO w TRANSPORTING n into.",
  "READ TABLE t INDEX 1 TRANSPORTING INTO w.",
  "READ TABLE t INDEX 1 INTO w COMPARING o->v TRANSPORTING o->v.",
  "READ TABLE t INTO w TRANSPORTING k WHERE n = 1.",
  "READ TABLE t INTO w TRANSPORTING ALL FIELDS WHERE n = 1.",
  "READ TABLE t INTO w TRANSPORTING NO FIELDS WHERE n = 1.",
  "READ TABLE t INTO w BINARY SEARCH WHERE n = 1.",
];

statementExpectFail(fail, "READ TABLE");

const keyUserFail = [
  {abap: `READ TABLE lt_tab USING KEY (lv_key) INTO lv.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `READ TABLE t INTO w WHERE (cond).`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
];

statementVersionFail(keyUserFail, "READ TABLE-WHERE-DYN KeyUser restrictions");
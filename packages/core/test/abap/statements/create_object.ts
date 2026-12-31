import {statementType, statementVersionFail, statementVersionOk} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  "CREATE OBJECT lo_obj.",
  "CREATE OBJECT go_lencode EXPORTING it_lengths = lt_lengths.",
  "CREATE OBJECT mo_plugin TYPE (ls_objtype_map-plugin_class).",
  "CREATE OBJECT lo_source EXPORTING clskey = is_clskey EXCEPTIONS sdfd = 1 OTHERS = 2.",
  "CREATE OBJECT ei_page TYPE lcl_gui_page_commit EXPORTING io_repo  = mo_repo io_stage = mo_stage.",
  "CREATE OBJECT lo_ref TYPE (lv_classname) PARAMETER-TABLE lt_otab.",
  "CREATE OBJECT lo_root AREA HANDLE lo_area.",
  "CREATE OBJECT lo_root AREA HANDLE io_handle TYPE (lv_name) EXPORTING iv_name = lv_name.",
  `CREATE OBJECT lo_object TYPE (l_imp)
  PARAMETER-TABLE l_tab_parmbind
  EXCEPTION-TABLE l_tab_excpbind.`,
  "CREATE OBJECT class_under_test FOR TESTING.",
];

statementType(tests, "CREATE OBJECT", Statements.CreateObject);

const versionsFail = [
  {abap: `CREATE OBJECT lo_root AREA HANDLE lo_area.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
  {abap: `CREATE OBJECT lo_obj.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `CREATE OBJECT class_under_test FOR TESTING.`, rel: Release.v755},
];

statementVersionFail(versionsFail, "CREATE OBJECT");

const versionsOk = [
  {abap: `CREATE OBJECT class_under_test FOR TESTING.`, rel: Release.v756},
  {abap: `CREATE OBJECT class_under_test FOR TESTING.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionOk(versionsOk, "CREATE OBJECT", Statements.CreateObject);

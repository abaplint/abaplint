import {Release, LanguageVersion} from "../../../src/version";
import {statementExpectFail, statementType, statementVersion, statementVersionFail, statementVersionOk} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";


const tests = [
  "CLASS-METHODS status IMPORTING io_repo TYPE REF TO lcl_repo.",
  "CLASS-METHODS get_message RETURNING VALUE(rv_message) TYPE string RAISING lcx_exception.",
  "CLASS-METHODS expo IMPORTING io_rep TYPE REF TO lcl_repo it_fil TYPE scts_tadir OPTIONAL.",
  "methods read IMPORTING iv_name TYPE clike CHANGING  cg_data TYPE any RAISING lcx_exception.",
  "METHODS create_dynpro IMPORTING !dynp_node TYPE REF TO if_ixml_element RAISING !zcx_zg_link.",
  "methods show IMPORTING iv_key            TYPE string VALUE(iv_current) TYPE i.",
  "CLASS-METHODS m1 IMPORTING !VALUE(iv_x) TYPE i.",
  "CLASS-METHODS m1 IMPORTING !REFERENCE(iv_x) TYPE i.",
  "CLASS-METHODS m1 IMPORTING !value(iv_x) TYPE i EXPORTING !value(ev_y) TYPE i.",
  "METHODS m1 RETURNING !VALUE(rv_x) TYPE i.",
  "METHODS m1 RETURNING !value(rv_x) TYPE i.",
  "CLASS-METHODS export IMPORTING iv_zip    TYPE abap_bool DEFAULT abap_true.",
  "METHODS convert_int FOR TESTING RAISING lcx_exception.",
  "METHODS refresh REDEFINITION.",
  "methods foobaaar final.",
  "methods BIND_ALV_OLE2 exceptions MISS_GUIDE.",
  "METHODS on_event FOR EVENT sapevent OF cl_gui_html_viewer.",
  "METHODS on_event ABSTRACT FOR EVENT sapevent OF cl_gui_html_viewer.",
  "methods ADAPT_PARAMETERS final redefinition .",
  "METHODS on_event FOR EVENT sapevent OF cl_gui_html_viewer IMPORTING action frame.",
  "METHODS methodblah IMPORTING is_clskey TYPE sdf RAISING lcx_foo cx_bar.",
  "METHODS add IMPORTING foo TYPE string OPTIONAL.",
  "METHODS add IMPORTING foo TYPE string OPTIONAL bar TYPE string OPTIONAL.",
  "CLASS-METHODS handler FOR EVENT message OF cl_ci_test_root IMPORTING !p_checksum_1.",
  "methods CONVERT changing !CO_sdf type ref to ZCL_sdf optional.",
  "methods ADD_NEW importing !IP_TYPE type zasdf default zc_bar=>foo.",
  "methods read abstract importing i_filename type csequence.",
  "methods add_abap IMPORTING it_abap  TYPE STANDARD TABLE.",
  "CLASS-METHODS user IMPORTING iv_user TYPE xubname DEFAULT sy-uname.",
  "methods find_dot_abapgit RAISING lcx_exception.",
  "METHODS add_entity EXPORTING VALUE(foobar) TYPE i.",
  "METHODS get_count IMPORTING iv_index TYPE i RETURNING VALUE(rv_value) TYPE i.",
  "methods CONSTRUCTOR importing foobar type ref to /IWBEP/IF_MGW_CONV_SRV_RUNTIME raising /IWBEP/CX_MGW_TECH_EXCEPTION .",
  "methods ADD importing OBJ type ANY optional CONTEXT type SIMPLE optional preferred parameter OBJ.",
  "METHODS check_input RAISING resumable(zcx_exception).",
  "class-methods SET_CELL_VALUE_IN_EXCEL changing value(CV_CELL_WIDTH) type I optional.",
  "methods foo importing it_foo type INDEX TABLE.",
  "class-methods get importing bar like lcl_cla=>field.",
  "METHODS method1 DEFAULT FAIL.",
  "METHODS foo IMPORTING inp TYPE LINE OF bar.",
  "METHODS method2 DEFAULT IGNORE.",
  "methods CONSTRUCTOR\n" +
  "  importing\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional\n" +
  "    foo type index table optional.",
  "METHODS format_message importing id like sy-msgid.",
  "METHODS format_message importing id like sy-msgid default sy-msgid.",
  "METHODS format_message importing lang type langu default '-'.",
  "CLASS-METHODS name IMPORTING REFERENCE(i_center) TYPE REF TO zcl_bar.",
  "METHODS blah IMPORTING is_blah LIKE LINE OF mt_blah.",
  "methods DESTRUCTOR NOT AT END OF MODE.",
  "methods name exporting !out type %_C_POINTER.",
  "METHODS run IMPORTING parameter TYPE zif_definitions~ty_type.",
  "CLASS-METHODS foo FOR TABLE FUNCTION bar.",
  "CLASS-METHODS foo FOR TABLE FUNCTION /foo/bar.",
  "class-methods run importing it_list like gt_list[].",

  `METHODS get_uri_query_parameter
    IMPORTING
      name      TYPE string
      default   TYPE string OPTIONAL
      mandatory TYPE abap_bool
    EXPORTING
      value     TYPE string.`,
  "METHODS m IMPORTING a TYPE i DEFAULT 5 optional TYPE i.",
  "METHODS m IMPORTING a TYPE i OPTIONAL optional TYPE i OPTIONAL.",
  "class-methods bar exceptions /space/cx_error.",
  "METHODS test1 ABSTRACT FOR TESTING RAISING cx_static_check.",
  `CLASS-METHODS connection_graph
    FOR DDL OBJECT
    OPTIONS CDS SESSION CLIENT REQUIRED.`,
  `CLASS-METHODS get_shortest_path AMDP OPTIONS CDS SESSION CLIENT current.`,
  `METHODS moo AMDP OPTIONS READ-ONLY CDS SESSION CLIENT current.`,
  `CLASS-METHODS m AMDP OPTIONS READ-ONLY IMPORTING VALUE(iv) TYPE i EXPORTING VALUE(ev) TYPE i.`,
  `CLASS-METHODS m AMDP OPTIONS READ-ONLY.`,
  `METHODS /ui2/bar.`,
  `METHODS /ui2/foo_bar RETURNING VALUE(ro_/ui2/moo) TYPE REF TO /ui2/boo.`,

  `METHODS validate_foo  FOR VALIDATE ON SAVE IMPORTING keys FOR foo~bar.`,
  `METHODS modify_foo    FOR MODIFY IMPORTING  keys FOR ACTION foo~bar RESULT result.`,
  `METHODS features_foo  FOR FEATURES IMPORTING keys REQUEST requested_features FOR bar RESULT result.`,
  `METHODS determine_foo FOR DETERMINE ON MODIFY IMPORTING keys FOR foo~bar.`,

  `CLASS-METHODS get_shortest_path
  AMDP OPTIONS CDS SESSION CLIENT current
  IMPORTING VALUE(i_airport_from) TYPE zabap_graph_spfli_edge-AirportFrom
            VALUE(i_airport_to)   TYPE zabap_graph_spfli_edge-AirportTo
  EXPORTING VALUE(e_routes)       TYPE tt_routes
  RAISING   cx_amdp_execution_error.`,

  `METHODS read FOR READ IMPORTING keys FOR READ /foo/bar RESULT result.`,
  `METHODS set_foo FOR DETERMINE ON SAVE IMPORTING keys FOR foo~set_foo.`,
  `METHODS create FOR MODIFY IMPORTING entities FOR CREATE item.`,
  `METHODS update FOR MODIFY IMPORTING entities FOR UPDATE header.`,
  `METHODS delete FOR MODIFY IMPORTING keys FOR DELETE links.`,
  `METHODS item FOR MODIFY IMPORTING enti FOR CREATE header\\_item.`,
  `METHODS item FOR READ IMPORTING keys FOR READ header\\_item FULL resqu RESULT result LINK association_links.`,

  `METHODS modify FOR BEHAVIOR IMPORTING
  roots_to_create FOR CREATE booking
  roots_to_update FOR UPDATE booking
  roots_to_delete FOR DELETE booking.`,

  `METHODS read FOR BEHAVIOR IMPORTING it_booking_key FOR READ booking RESULT et_booking.`,
  `METHODS lock FOR BEHAVIOR IMPORTING it_booking_key FOR LOCK booking.`,
  `METHODS lock FOR LOCK IMPORTING keys FOR LOCK /foo/bar.`,
  `METHODS foo FOR MODIFY IMPORTING sdf FOR ACTION sdf~sdf.`,
  `METHODS sdf FOR GLOBAL AUTHORIZATION IMPORTING REQUEST sdf FOR sdf RESULT sdf.`,
  `METHODS get_auth FOR INSTANCE AUTHORIZATION IMPORTING keys REQUEST requested_authorizations FOR ent RESULT result.`,
  `METHODS get_instance_features FOR INSTANCE FEATURES IMPORTING keys REQUEST requested_features FOR Project RESULT result.`,
  `METHODS GetDefaultsForChild FOR READ IMPORTING keys FOR FUNCTION Root~GetDefaultsForChild RESULT result.`,

  `methods ON_POPUP_NEEDED default ignore
    for event POPUP_NEEDED of zif_sdfds
    importing
      !ljlkja
      !safdsf .`,

  `METHODS
      precheck_update FOR PRECHECK
        IMPORTING entities FOR UPDATE Review.`,

  `METHODS precheck_delete FOR PRECHECK
        IMPORTING keys FOR DELETE Review.`,

  `METHODS
    augment FOR MODIFY
    IMPORTING
        entities_create FOR CREATE LabelAll\\_Label
        entities_update FOR UPDATE Label.`,

  `METHODS
    validatetransportrequest FOR VALIDATE ON SAVE
      IMPORTING
        KEYS FOR Label~ValidateTransportRequest.`,

  `METHODS get_global_features FOR GLOBAL FEATURES
    IMPORTING
    REQUEST REQUESTED_FEATURES FOR LabelText
    RESULT result.`,

  `METHODS earlynumbering_create FOR NUMBERING
        IMPORTING entities FOR CREATE Recipe.`,

  `METHODS check_auth FOR AUTHORIZATION
    IMPORTING it_entity_key REQUEST is_request FOR bar
    RESULT    rt_result.`,

  `METHODS doSave FOR DETERMINATION foo~dosave IMPORTING keys FOR bar.`,

  `METHODS valida FOR VALIDATION foobar~validateRatio IMPORTING keys FOR mmoo.`,

  `METHODS modify FOR BEHAVIOR IMPORTING foo FOR UPDATE moo.`,

  `class-methods get amdp options cds session client dependent
      importing value(iv_source) type /foo/bar.`,

  `METHODS reload FOR MODIFY abc FOR ACTION foo~reload.`,

  `METHODS on_event FOR ENTITY EVENT events FOR root~raised.`,
  `METHODS on_event FOR ENTITY EVENT IMPORTING events FOR root~raised.`,
  `METHODS on_event FINAL FOR ENTITY EVENT IMPORTING REFERENCE(events) FOR root~raised.`,
  `METHODS on_events FOR ENTITY EVENT
    created_events FOR root~created
    changed_events FOR root~changed
    deleted_events FOR root~deleted.`,

  `METHODS m_returning_table_for_create
    RETURNING VALUE(instances) TYPE TABLE FOR CREATE z_i_entity.`,
  `METHODS m_importing_response_mapped
    IMPORTING mapped TYPE RESPONSE FOR MAPPED EARLY z_i_entity OPTIONAL.`,
  `METHODS m_importing_action_result
    IMPORTING result TYPE TABLE FOR ACTION RESULT z_i_entity~Approve OPTIONAL.`,
  `METHODS m_importing_read_result
    IMPORTING result TYPE TABLE FOR READ RESULT z_i_entity OPTIONAL.`,
];
statementType(tests, "METHODS", Statements.MethodDef);


const versions = [
  {abap: "METHODS method2 DEFAULT IGNORE.", rel: Release.v740sp08},
  {abap: "CLASS-METHODS calc FOR SCALAR FUNCTION some_ddl_function.", rel: Release.v758},
  {abap: "CLASS-METHODS calc FOR SCALAR FUNCTION /foo/bar.", rel: Release.v758},
];
statementVersion(versions, "METHODS", Statements.MethodDef);

const fails = [
  "METHODS test1 FOR TESTING RETURNING VALUE(vbeln) TYPE string.",
  "METHODS foo EXPORTING bar TYPE ANY STRUCTURE.",
  "METHODS foo RETURNING VALUE(bar) TYPE ANY STRUCTURE.",
  "CLASS-METHODS on_event FOR ENTITY EVENT events FOR root~raised.",
  "CLASS-METHODS determine_parameters RETURNING VALUE(rs_parameters) TYPE ty_parameters RAISING ycx_see IMPORTING io_owner TYPE REF TO ycl_see_history io_session TYPE REF TO zif_gg_session_v1.",
  "METHODS foo RAISING cx_foo EXPORTING bar TYPE i.",
  "METHODS foo RETURNING VALUE(rv_bar) TYPE i IMPORTING baz TYPE i.",
  "METHODS foo EXCEPTIONS bar IMPORTING baz TYPE i.",
  "CLASS-METHODS calc FOR SCALAR FUNCTION.",
  "CLASS-METHODS calc FOR SCALAR some_ddl_function.",
];
statementExpectFail(fails, "MethodDef");

statementVersionOk([
  {abap: "METHODS foo IMPORTING bar TYPE ANY STRUCTURE.", rel: Release.v916},
  {abap: "METHODS foo IMPORTING bar TYPE ANY STRUCTURE OPTIONAL.", rel: Release.v916},
  {abap: "METHODS foo CHANGING bar TYPE ANY STRUCTURE.", rel: Release.v916},
  {abap: "METHODS foo CHANGING bar TYPE ANY STRUCTURE OPTIONAL.", rel: Release.v916},
  {abap: "METHODS foo IMPORTING bar TYPE ANY STRUCTURE CHANGING baz TYPE ANY STRUCTURE.", rel: Release.v916},
], "METHODS TYPE ANY STRUCTURE v916", Statements.MethodDef);

const keyUserFail = [
  {abap: `METHODS foo AMDP OPTIONS CDS SESSION CLIENT CURRENT.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `METHODS foo EXCEPTIONS bar.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `METHODS foo FOR TABLE FUNCTION zfoo.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `METHODS on_event FOR ENTITY EVENT events FOR root~raised.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
];

statementVersionFail(keyUserFail, "METHODS KeyUser restrictions");

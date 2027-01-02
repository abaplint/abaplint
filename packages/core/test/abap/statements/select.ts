/* eslint-disable max-len */
import {expect} from "chai";
import {statementType, statementVersion, statementVersionOk, statementVersionFail, statementExpectFail, getStatements} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {Version, Release, LanguageVersion} from "../../../src/version";

const tests = [
  "SELECT SINGLE objct FROM tobj INTO lv_objct WHERE objct = ms_item-obj_name.",
  "SELECT SINGLE * FROM tadir INTO rs_ta WHERE pgmid = iv_pg AND object = iv_ob AND obj LIKE lv_obj.",
  "SELECT * FROM tadir INTO CORRESPONDING FIELDS OF TABLE rt_tadir WHERE devclass = iv_package ORDER BY PRIMARY KEY.",
  "SELECT COUNT(*) FROM reposrc WHERE progname = <ls_tadir>-obj_name AND r3state = 'A'.",
  "SELECT ext~clsname FROM vseoextend AS ext INTO TABLE lt_plugin_class WHERE ext~refclsname = 'sdf' AND ext~version = '1'.",
  "SELECT SINGLE cdat udat cnam FROM reposrc INTO (lv_cdat, lv_udat, lv_cnam) WHERE progname = <ls_result>-sobjname.",
  "SELECT * FROM (c_tabname) INTO TABLE rt_content.",
  "SELECT name FROM cross INTO TABLE lt_cross WHERE ( type = '3' OR type = 'N' ) AND name = lt_name-table_line.",
  "SELECT name FROM cross INTO TABLE lt_cross FOR ALL ENTRIES IN lt_name WHERE name = lt_name-table_line.",
  "SELECT e070~trkorr as4user FROM e070 INNER JOIN e071 ON e070~trkorr = e071~trkorr INTO TABLE gt_objects.",
  "SELECT COUNT( * ) FROM dd08l WHERE arbgb = <ls_t100>-arbgb.",
  "SELECT * INTO TABLE gt_sbook[] FROM sbook UP TO 10 ROWS.",
  "SELECT zfoo~bar zbar~foo INTO TABLE rt_data FROM zfoo JOIN zbar ON field1 = field1 FOR ALL " +
    "ENTRIES IN it_matnr WHERE blah = lv_value.",
  "SELECT COUNT( * ) INTO rv_count FROM foo INNER JOIN bar ON bar~field = foo~field WHERE mat_id IN it_mat_id.",
  "SELECT name INTO TABLE lt_icon FROM icon WHERE name IN s_icon ORDER BY name.",
  "SELECT obj_name FROM tadir INTO TABLE lt_tadir WHERE devclass IN ( SELECT devclass FROM tadir WHERE object = 'PROG' ).",
  "SELECT * UP TO 2 ROWS FROM t005t INTO TABLE lt_test.",
  "SELECT * FROM t006a APPENDING CORRESPONDING FIELDS OF TABLE lt_texts WHERE spras = sy-langu AND msehi = 'ASDF'.",
  "SELECT COUNT(*) INTO dbcount FROM vbak WHERE (where_clause).",
  "SELECT t1~ebeln t1~ebelp FROM eket AS t1 JOIN eket AS t2 ON t1~ebeln = t2~ebeln AND t1~ebelp = t2~ebelp \n" +
    "INTO CORRESPONDING FIELDS OF TABLE rt_data.",
  "SELECT COUNT(*) FROM /bobf/act_conf WHERE name = 'ZFOO'.",
  "SELECT * FROM zfoobar CLIENT SPECIFIED INTO TABLE rt_data WHERE mandt = '111'.",
  "SELECT SINGLE FOR UPDATE * FROM ZFOOBAR WHERE NAME_ID = lv_name.",
  "SELECT SINGLE FOR UPDATE * FROM ztab WHERE k = @lv INTO @DATA(lv) CONNECTION (lv_con).",
  "SELECT SINGLE FOR UPDATE * FROM ztab WHERE k = @lv INTO @lv2 CONNECTION (lv_con).",
  "SELECT * FROM zfoo BYPASSING BUFFER INTO TABLE lt_table WHERE foo = lv_bar.",
  "SELECT SINGLE MAX( version ) FROM zfoo INTO lv_version.",
  "SELECT SINGLE MAX( version ) FROM zfoo INTO lv_version BYPASSING BUFFER WHERE " +
    "expression = ls_foobar-expression AND ( moo = 'A' OR boo = 'I' ).",
  "SELECT (lv_fields) FROM (gc_table) INTO CORRESPONDING FIELDS OF TABLE <lt_moo> " +
    "FOR ALL ENTRIES IN it_salesdoc_header WHERE foo = bar-foo.",
  "SELECT * FROM zfoo INTO TABLE lt_tab WHERE SPRAS IN (SY-LANGU,'E') AND MENU EQ 'BAR'.",
  "select foo~bname bar~name_first into table lt_table from foo left outer join bar on foo~mandt = bar~mandt and foo~bname = bar~bname.",
  "SELECT SINGLE node_key FROM snwd_bpa INTO @DATA(node_key).",
  "SELECT SINGLE node_key FROM snwd_bpa INTO @DATA(node_key) WHERE bp_id = @lv_bp_id.",
  "SELECT SINGLE * FROM sflight INTO CORRESPONDING FIELDS OF @return WHERE carrid = @i_flight_number.",
  "SELECT SINGLE * FROM sflight INTO @return WHERE carrid = @i_flight_number.",
  "SELECT SINGLE carrid, connid FROM sflight INTO @return.",
  "SELECT SINGLE carrid, connid, fldate FROM sflight INTO CORRESPONDING FIELDS OF @return WHERE carrid = @i_flight_number.",
  "SELECT SINGLE carrid, connid, fldate FROM sflight INTO CORRESPONDING FIELDS OF @DATA(return) WHERE carrid = @i_flight_number.",
  "SELECT * FROM zags_objects INTO TABLE @DATA(rt_list) WHERE repo = '345' ##SELECT_FAE_WITH_LOB[DATA_RAW].",

  "SELECT marc~matnr marc~werks marc~herkl\n" +
  "       mara~ntgew mara~gewei marc~beskz\n" +
  "  FROM marc JOIN mara ON marc~matnr = mara~matnr\n" +
  "  INTO TABLE rt_data\n" +
  "  FOR ALL ENTRIES IN it_matnr\n" +
  "  WHERE mara~matnr = it_matnr-matnr\n" +
  "  AND marc~werks = iv_werks.",

  "SELECT * INTO CORRESPONDING FIELDS OF TABLE lt_list\n" +
  "  FROM ( foo LEFT JOIN bar ON foo~boo = bar~car )\n" +
  "  UP TO lv_rows ROWS\n" +
  "  WHERE foo~blah IN lt_blah\n" +
  "  AND   foo~sdf IN lt_sdf.",

  "select unit FROM zfoobar INTO TABLE lt_tab \n" +
  "  UP TO lv_max ROWS\n" +
  "  WHERE dest_name IN lv_dest\n" +
  "  and ( unit = asdf\n" +
  "  OR    unit = fooo )\n" +
  "  GROUP BY unit_id.",

  "SELECT foo bar FROM ztab AS t\n" +
  "  INTO CORRESPONDING FIELDS OF TABLE result\n" +
  "  WHERE lang = lv_lang\n" +
  "  AND EXISTS ( SELECT * FROM zother AS s\n" +
  "  WHERE s~type = t~type AND field = 'X' ).",

  "SELECT * FROM zfoo \n" +
  "  UP TO 1000 ROWS \n" +
  "  INTO TABLE lt_result \n" +
  "  WHERE name = iv_name\n" +
  "  AND moo NOT IN ( SELECT msgnr FROM zbar\n" +
  "  WHERE name = iv_name ).",

  "select count(*) into (count) from ztab where bar is not null.",
  "SELECT num MAX( count ) COUNT( * ) INTO TABLE lt_tab FROM zfoo.",
  "SELECT COUNT( DISTINCT id ) FROM zfoo INTO lv_cnt.",
  "SELECT SINGLE id FROM ztab connection (lv_con) INTO lv_id.",
  "SELECT SUM( value ) FROM table INTO lv_count.",
  "SELECT AVG( value ) FROM ztable INTO lv_avg.",
  "SELECT AVG( DISTINCT value ) FROM ztable INTO lv_avg.",
  "SELECT carrid, connid FROM sflight INTO CORRESPONDING FIELDS OF TABLE @flight FOR ALL ENTRIES IN @carriers.",
  "SELECT SINGLE blah INTO lv_blah FROM dbtable WHERE posid = foo-bar AND field IN ( '02', '30' ).",
  "SELECT matnr, werks FROM ztable INTO TABLE @DATA(lt_result) WHERE matnr IN @s_matnr AND werks IN @s_werks.",
  "select posnr min( edatu ) into table li_vbep from vbep where vbeln = li_vbbe-vbeln and wmeng > 0 group by vbeln posnr.",

  "SELECT SINGLE ebeln ebelp\n" +
  "  INTO ( lv_ebeln , lv_ebeln )\n" +
  "  FROM ekpo\n" +
  "  BYPASSING BUFFER\n" +
  "  WHERE ebeln = lv_ebeln\n" +
  "  AND matnr = is_data-matnr\n" +
  "  AND lgort = is_data-lgort.",

  // todo
  /*
  "SELECT * FROM ztable\n" +
  "  INTO CORRESPONDING FIELDS OF TABLE gt_table\n" +
  "  WHERE group = gv_group\n" +
  "  AND matkl <= gs_header-matkl\n" +
  "  AND version IN  ('', g_header-version)\n" +
  "  AND portal  IN ('', g_portal(5))\n" +
  "  ORDER BY field1 DESCENDING\n" +
  "  field2 DESCENDING.",
*/

  "SELECT * FROM /space/table INTO TABLE lt_result\n" +
  "  WHERE field1 = value\n" +
  "  AND ( field4 = 'AA' OR field4 = 'BB' )\n" +
  "  AND field2 => gv_moo\n" +
  "  AND field3 <= gv_bar\n" +
  "  ORDER BY field1 field2 DESCENDING.",

  "SELECT * FROM ztable\n" +
  "  UP TO @lv_count ROWS\n" +
  "  INTO TABLE @DATA(lt_data)\n" +
  "  WHERE status = ' '\n" +
  "  ORDER BY change ASCENDING.",

  "SELECT SINGLE field1, field2\n" +
  "  INTO (@<ls_data>-field1, @<ls_data>-field2)\n" +
  "  FROM ztable\n" +
  "  WHERE matnr = @<ls_data>-matnr\n" +
  "  AND werks = @<ls_data>-werks.",

  "SELECT field FROM table INTO TABLE @DATA(lt_result) WHERE moo IN ( @gc_foo , @gc_bar ).",
  "SELECT kunnr APPENDING CORRESPONDING FIELDS OF TABLE lt_record FROM tab WHERE field = a_field.",
  "SELECT pernr FROM pa0002 INTO TABLE lt_pernr UP TO 100 ROWS WHERE pernr = SOME ( select pernr FROM pa9510 ).",
  "SELECT * FROM table INTO TABLE lt_tab WHERE field LIKE search ESCAPE '#'.",
  "SELECT * FROM table INTO TABLE lt_tab %_HINTS ORACLE 'FIRST_ROWS'.",
  "SELECT foo INTO TABLE gt_result FROM ztable %_HINTS ORACLE 'ORDERED' ORACLE 'USE_NL(&table2&)'.",
  "SELECT * FROM ztab INTO TABLE @DATA(lt_r) %_HINTS HDB @lv_hint DB2 @lv_hint ORACLE @lv_hint.",
  "SELECT * FROM ztab INTO TABLE @DATA(lt_r) %_HINTS HDB lv_hint DB2 lv_hint.",
  "SELECT * FROM ztab INTO TABLE @DATA(lt_r) %_HINTS HDB '&prefer_join 0&' HDB '&prefer_union_all 1&'.",
  "SELECT * FROM ztab INTO TABLE @DATA(lt_r) %_HINTS ADABAS go_hints->adabas AS400 go_hints->as400 HDB go_hints->hdb.",
  "SELECT SINGLE FROM table FIELDS field INTO @DATA(lv_field).",
  "SELECT SINGLE @abap_true FROM dd03l INTO @DATA(lv_exists) WHERE tabname = @lv_tabname AND as4local = 'A'.",
  "SELECT field1, field2 FROM ztab INTO TABLE @DATA(lt_result) WHERE field = @lv_field ORDER BY field1, field2.",
  "SELECT field FROM tab INTO TABLE @rt_delta WHERE clas IN ( 'VALUE1' , 'VALUE2' ) ORDER BY clas.",
  "SELECT SINGLE a, b INTO (@ls_foo-b, @ls_foo-a) FROM table.",
  "SELECT SINGLE 'X' FROM ztable INTO @DATA(lv_exist) WHERE field = 'F'.",
  "SELECT SINGLE field INTO lv_total FROM ztab WHERE invts = ( SELECT MIN( invts ) FROM table2 WHERE field = lv_value ).",
  "SELECT SINGLE field FROM ztable WHERE name = @( 'sdf' ) INTO @DATA(foo1).",
  "SELECT FROM ztab FIELDS fieldname INTO TABLE @DATA(lt_result).",
  "SELECT SINGLE FROM ztab FIELDS fieldname INTO @DATA(lt_result).",
  "SELECT SINGLE FOR UPDATE FROM ztab FIELDS fieldname INTO @DATA(lt_result).",

  "SELECT field\n" +
  "  INTO TABLE @DATA(lt_result1)\n" +
  "  FROM ( ( tab1\n" +
  "  INNER JOIN tab2 ON tab1~key = tab2~key )\n" +
  "  INNER JOIN tab3 ON tab1~key = tab3~key ) WHERE foo = bar.",

  "SELECT field\n" +
  "  INTO TABLE @DATA(lt_result1)\n" +
  "  FROM ( ( tab1\n" +
  "  INNER JOIN tab2 ON tab1~key = tab2~key )\n" +
  "  INNER JOIN tab3 ON tab1~key = tab3~key ).",

  "SELECT SINGLE * FROM *moo WHERE foo = bar.",
  "SELECT SINGLE * FROM ztable WHERE host = @lv_host INTO @DATA(ls_config).",
  "SELECT SINGLE * FROM ztable WHERE lower( host ) = @lv_host INTO @DATA(ls_config).",
  "SELECT bname, bcode FROM usr02 GROUP BY bname, bcode INTO TABLE @DATA(result).",
  `SELECT f FROM t1 INNER JOIN ( t2 ) ON t1~k = t2~k INTO TABLE @DATA(lt_r).`,
  `SELECT f FROM t1 INNER JOIN ( t2 AS x ) ON t1~k = x~k INTO TABLE @DATA(lt_r).`,
  `SELECT f FROM t1 LEFT OUTER JOIN ( t2 LEFT JOIN t3 ON t2~k = t3~k ) ON t1~k = t2~k INTO TABLE @DATA(lt_r).`,
  `SELECT f FROM t1 LEFT OUTER JOIN ( ( t2 INNER JOIN t3 ON t2~k = t3~k ) LEFT JOIN t4 ON t3~k = t4~k ) ON t1~k = t2~k INTO TABLE @DATA(lt_r).`,
  `SELECT f FROM t1 WHERE f IN ( SELECT f FROM t1 JOIN ( t2 JOIN t3 ON t2~k = t3~k ) ON t1~k = t2~k ) INTO TABLE @DATA(lt_r).`,
  `SELECT f INTO TABLE @lt CONNECTION (lv_con) FROM t1.`,
  `SELECT f INTO TABLE @lt CONNECTION (lv_con) FROM ( t1 JOIN t2 ON t1~k = t2~k ).`,
  `SELECT f INTO CORRESPONDING FIELDS OF TABLE @lt CONNECTION (lv_con) FROM ( ( ( t1 JOIN t2 ON t1~k = t2~k ) LEFT OUTER JOIN t3 ON t1~k = t3~k ) LEFT OUTER JOIN t4 ON t1~k = t4~k ) WHERE lv = lv2.`,
  `SELECT f FROM ( t1 INNER JOIN t2 ON t1~k = t2~k ) INTO TABLE @lt CONNECTION (lv_con) WHERE k = @lv.`,

  `SELECT *
FROM /abc/def_c_clearing_history(
  p_language     = @sy-langu,
  p_company_code = @ms_document-company_code
)
INTO CORRESPONDING FIELDS OF TABLE @mt_journal
ORDER BY PRIMARY KEY ##DB_FEATURE_MODE[VIEWS_WITH_PARAMETERS].`,

  `SELECT SINGLE * FROM @lt_fields AS SemanticKeyAlias WHERE name = @ls_semantic_key INTO @DATA(result).`,

  `SELECT DISTINCT MAX( moo ) FROM ztable INTO ev_max WHERE foo = bar.`,

  `select count(*) as score from sdfsd where object = @object_id-object and obj_name = @object_id-obj_name into @data(count).`,

  `SELECT SINGLE foo FROM bar WHERE column IN (sdf, char-).`,

  `SELECT DISTINCT roosourcet~oltpsource,
  roosourcet~txtsh,
  roosourcet~txtmd,
  roosourcet~txtlg INTO TABLE @DATA(lt_roosourcet)
  FROM roosourcet JOIN /xyz/ztest ON /xyz/ztest~oltpsource = roosourcet~oltpsource
  FOR ALL ENTRIES IN @lt_active
  WHERE roosourcet~oltpsource = @lt_active-oltpsource
  AND roosourcet~objvers = 'A'
  AND roosourcet~langu = 'E'.`,

  `
  SELECT DISTINCT b~partner, c~name_first, c~name_last, c~name_org1, c~name_grp1, a~mc_city1, a~post_code1, l~vendor, b~iban
  FROM but0bk AS b
  INNER JOIN but000 AS c
    ON b~partner = c~partner
  INNER JOIN but020 AS d
    ON b~partner = d~partner
  INNER JOIN adrc AS a
    ON d~addrnumber = a~addrnumber
  INNER JOIN cvi_vend_link AS l
    ON l~partner_guid = c~partner_guid
  WHERE b~iban = 'IBAN'
UNION DISTINCT
SELECT DISTINCT b~partner, c~name_first, c~name_last, c~name_org1, c~name_grp1, a~mc_city1, a~post_code1, l~vendor, t~iban
  FROM tiban AS t
  INNER JOIN but0bk AS b
    ON  t~banks = b~banks
    AND t~bankl = b~bankl
    AND t~bankn = b~bankn
    AND t~bkont = b~bkont
  INNER JOIN but000 AS c
    ON b~partner = c~partner
  INNER JOIN but020 AS d
    ON b~partner = d~partner
  INNER JOIN adrc AS a
    ON d~addrnumber = a~addrnumber
  INNER JOIN cvi_vend_link AS l
    ON l~partner_guid = c~partner_guid
  WHERE t~iban = 'IBAN'
  INTO TABLE @DATA(foo).`,

  `SELECT @zcl_class=>option-eq AS option, devclass AS low
    FROM tdevc
    INTO CORRESPONDING FIELDS OF TABLE @target.`,

  `SELECT * FROM cds_view WITH PRIVILEGED ACCESS WHERE test = @foo INTO CORRESPONDING FIELDS OF TABLE @rt_values.`,
  `SELECT foo, bar FROM dbtab WHERE id = @key-id AND name IS NOT INITIAL INTO TABLE @DATA(result).`,
  "SELECT COUNT( DISTINCT ( field ) ) FROM voided INTO @DATA(lv_result).",
  `SELECT SINGLE * FROM usr02 INTO @DATA(sdf) WHERE bname = @text-001.`,
  `SELECT SINGLE foo, bar FROM tab INTO (@lv_moo, @DATA(lv_bar)).`,
  `SELECT SINGLE FROM rfcdes FIELDS rfcdest WHERE rfcdest = @lv_rfcdes INTO @lv_rfcdes.`,
  `SELECT SINGLE FROM tadir FIELDS object, obj_name WHERE devclass = @co_package INTO @DATA(ls_object).`,

  `SELECT a~bar, c~*
    FROM bar AS a
    INNER JOIN moo AS b ON a~field1 = b~field2
    INNER JOIN sdf AS c ON c~field3 = b~field4
    INTO TABLE @DATA(lt_final).`,

  `SELECT SINGLE SUM( reserved + reserved ) FROM bar1 INTO @DATA(sdfsd1).`,
  `SELECT SINGLE SUM( reserved + reserved + reserved ) FROM bar1 INTO @DATA(sdfsd1).`,
  `SELECT SINGLE SUM( reserved - reserved ) FROM bar2 INTO @DATA(sdfsd2).`,
  `SELECT SINGLE SUM( reserved * reserved ) FROM bar3 INTO @DATA(sdfsd3).`,

  `SELECT CAST( dfsds AS CHAR( 8 ) ) AS sdf
  FROM dsfsd
  ORDER BY sdfd
  INTO TABLE @DATA(lt_data).`,

  `SELECT DISTINCT ( mestyp ) INTO CORRESPONDING FIELDS OF TABLE @lt_edimsg FROM edimsg.`,
  `SELECT ( mestyp ) INTO CORRESPONDING FIELDS OF TABLE @lt_edimsg FROM edimsg.`,

  `SELECT monster_number, name
    FROM ztmonster_header
    WHERE eas_days + sanity_percentage > 100
    INTO TABLE @DATA(old_sane_monster_list).`,

  `SELECT SINGLE 1 + 1 FROM ztab INTO @DATA(sdf).`,

  `SELECT 'SICF'              AS  main_object,
src~icf_name && src~icfparguid          AS main_obj_name,
src~icf_langu         AS language,
src~icf_docu          AS description,
'icfdocu' AS txttab
FROM icfdocu AS src
APPENDING CORRESPONDING FIELDS OF TABLE @ta_result
WHERE icf_docu IN @search_range
 AND icf_langu     LIKE @language.`,

  `SELECT kbetr * 1 FROM a950 INTO TABLE @tm_data.`,
  `SELECT kbetr * ( 1 ) FROM a950 INTO TABLE @tm_data.`,
  `SELECT kbetr * ( -1 ) FROM a950 INTO TABLE @tm_data.`,
//  `SELECT kbetr * ( 1 + 1 ) FROM a950 INTO TABLE @tm_data.`,

  `SELECT mwskz AS tax_code,
CASE shkzg
  WHEN 'H' THEN ABS( hwbas )
  WHEN 'S' THEN ABS( hwbas ) * -1
END AS tax_base_amount_lc
FROM bset
WHERE bukrs = @is_doc_key-company_code
ORDER BY tax_code
INTO CORRESPONDING FIELDS OF TABLE @lt_document_tax_data.`,

  `SELECT name, monster_number,
CAST( strength AS FLTP ) / CAST( sanity_percentage AS FLTP )
AS scariness_ratio
FROM z4t_monster_head
INTO TABLE @DATA(scariness_table).`,

  `SELECT SINGLE paymentterms
FROM z4tmonster_bdata
INTO @DATA(payment_terms)
WHERE ordernumber EQ @is_order_item-order_number
AND   itemnumber  EQ (
SELECT
coalesce( item~itemnumber , header~itemnumber )
FROM z4t_order_items
LEFT OUTER JOIN z4tmonster_bdata AS header
ON header~ordernumber = z4t_order_items~order_number AND
   header~itemnumber  = @lc_header_posnr
LEFT OUTER JOIN z4tmonster_bdata AS item
  ON item~ordernumber = z4t_order_items~order_number AND
     item~itemnumber  = z4t_order_items~order_item
WHERE z4t_order_items~order_number EQ @is_order_item-order_number
AND   z4t_order_items~order_item   EQ @is_order_item-order_item ).`,

  `SELECT
concat( monster_number, replace( sdf, dfdsfs , name ) )
AS monster_description,
length( weapon ) AS weapon_length
FROM z4t_monster_head
WHERE hat_size = @( helper_function->hat_size_of_the_day( ) )
INTO TABLE @DATA(evilized_monster_weapons).`,

  `SELECT * FROM /foo/bar INTO CORRESPONDING FIELDS OF TABLE lt_texts WHERE id = /foo/if_bar~key-id.`,
  `SELECT SINGLE * FROM t100 INTO sdf WHERE arbgb = lv_foo(2).`,
  `SELECT SINGLE matnr AS mara-matnr FROM mara INTO @ls_materiale.`,
  `SELECT SINGLE * FROM t100 INTO NEW @DATA(sdfs).`,

  `SELECT foobar~aufnr, foobar~objnr
    FROM foobar
    INNER JOIN cdhdr AS h ON concat( @ls_mandt , foobar~aufnr ) = h~objectid
    WHERE foobar~aufnr IN @blah
    AND h~objectclas = 'ABC'
    INTO TABLE @gt_tab.`,

  `SELECT * INTO TABLE lt_but000
FROM but000
WHERE  but000~partner IN ('1000' , '2000' , '3000' ).`,

  `SELECT * FROM sdf WHERE tabname IN (@val, 'sdf') INTO TABLE @tab.`,

  `SELECT foo AS bar,
    CAST( SUM( CAST( field AS DEC( 10, 3 ) ) ) AS CHAR( 10 ) ) AS something
    FROM @it AS t1
    GROUP BY field1, field2
    INTO CORRESPONDING FIELDS OF TABLE @rt_load.`,

  `SELECT * FROM ztab INTO TABLE @DATA(lt) WHERE field IN ( @lc1,@lc2 ).`,
  `SELECT CAST( round( SUM( CAST( field AS DEC( 13, 3 ) ) ), 0 ) AS CHAR( 17 ) ) AS something FROM ztab INTO TABLE @DATA(lt).`,
  `SELECT SUM( DISTINCT f1 ) AS sum FROM usr01 INTO TABLE @DATA(itab).`,

  `SELECT * FROM edidc INTO TABLE tab
    WHERE ( ( credat = lv_date AND cretim >= lv_time )
    OR ( credat = lv_date AND cretim =< lv_time ) )
    AND mestyp = 'ASDF'.`,

  `SELECT FROM some_table
    FIELDS DISTINCT fieldname AS name
    INTO CORRESPONDING FIELDS OF TABLE @result.`,

  `SELECT field1, field2 FROM zfoo
    WHERE created_on IN @it_created_on
    ORDER BY mandt, created_on
    %_HINTS ORACLE 'INDEX(ZFOO~Y20)'
    INTO TABLE @lt_foo ##SUBRC_OK.`,

  `SELECT field1, field2 FROM zfoo
    WHERE created_on IN @it_created_on
    %_HINTS ORACLE 'INDEX(ZFOO~Y20)'
    INTO TABLE @lt_foo ##SUBRC_OK.`,

  `SELECT field1, field2 FROM zfoo
    %_HINTS ORACLE 'INDEX(ZFOO~Y20)'
    INTO TABLE @lt_foo ##SUBRC_OK.`,

  `SELECT field1, field2 FROM zfoo
    %_HINTS ORACLE 'INDEX(ZFOO~Y20)'
    INTO TABLE @lt_foo
    UP TO 100 ROWS ##SUBRC_OK. `,

  `select orig~id, orig~parentid,
     coalesce( refm~domainid, ref~domainid, orig~domainid ) as domainid,
     case when refm~id is not null then 4 else case when ref~id is not null then 5 end end as scope
     from      zorig    as orig
     left join zref     as ref  on orig~reff = ref~id
     appending table @join.`,

  `SELECT object FROM tadir WHERE @( strlen( 'asd' ) ) = 2 INTO TABLE @DATA(TEST).`,

  `SELECT SINGLE MAX( field )
     FROM /foo/gl_bar
     INTO @sdfsdf
     GROUP BY field.`,

  `SELECT *
     FROM /foo/bar
     WHERE fieldname = ( ( SELECT MAX( fieldname ) FROM /moo/foo ) )
     INTO CORRESPONDING FIELDS OF TABLE @/foo/cl_clas=>gt.`,

  `SELECT gla, \\_skat-txt50, indi
    FROM /foo/bar
    WHERE indi = @abap_false
    AND \\_skat-spras = @sy-langu
    AND field         = 'FOO'
    ORDER BY gla ASCENDING
    INTO TABLE @lt.`,

  `SELECT foo bar FROM ksml
    INTO TABLE lt
    GROUP BY foo bar
    HAVING count( * ) > 1.`,

  `SELECT MAX( f1 ) INTO TABLE @et FROM ztab WHERE f2 EQ iv HAVING NOT MAX( f1 ) IS NULL.`,

  `SELECT MAX( f1 ) INTO @wa FROM ztab WHERE f2 EQ iv HAVING MAX( f1 ) IS NOT NULL.`,

  `SELECT MIN( f1 ) MAX( f1 ) INTO ( ls-low , ls-high ) FROM ztab WHERE f2 IN it HAVING NOT MIN( f1 ) IS NULL AND NOT MAX( f1 ) IS NULL.`,

  `SELECT f1 SUM( f2 ) AS s1 SUM( f3 ) AS s2 FROM ztab INTO CORRESPONDING FIELDS OF TABLE @lt GROUP BY f1 HAVING SUM( f2 ) <> 0 OR SUM( f3 ) <> 0.`,

  `SELECT f1 SUM( ABS( f2 ) ) AS s1 MAX( f3 ) AS s2 INTO CORRESPONDING FIELDS OF TABLE @lt FROM ztab GROUP BY f1 HAVING SUM( ABS( f2 ) ) <> MAX( f3 ).`,

  `SELECT f1 FROM ztab GROUP BY f1 HAVING f1 IS NULL INTO TABLE @lt.`,

  `SELECT f1 INTO TABLE @lt FROM ztab AS t1 GROUP BY f1 HAVING f1 <= ( SELECT MAX( f1 ) FROM ztab AS t2 ).`,

  `SELECT f1 SUM( f2 ) AS s FROM ztab AS t1 GROUP BY f1 HAVING COUNT( * ) > ( SELECT COUNT( * ) FROM ztab2 WHERE f3 = SUM( t1~f2 ) ) INTO TABLE @lt.`,

  `SELECT f1 FROM ztab GROUP BY f1 HAVING COUNT( * ) >= ALL ( SELECT COUNT( * ) FROM ztab2 GROUP BY f2 ) INTO CORRESPONDING FIELDS OF TABLE @et.`,

  `SELECT f1 FROM ztab GROUP BY f1 HAVING f1 IN ( SELECT DISTINCT f2 FROM ztab2 WHERE f3 = f1 ) INTO TABLE @lt.`,

  `SELECT SINGLE COUNT( * ) INTO lv_cnt FROM ztab WHERE (lv_where) GROUP BY (lv_grp) HAVING COUNT( * ) > 1.`,

  `SELECT SINGLE (lv_fields) FROM ztab GROUP BY (lv_grp) HAVING (lv_having) INTO @wa.`,

  `SELECT SINGLE MAX( col ) INTO @wa FROM ztab CONNECTION (lv_con) WHERE col = @lv HAVING MAX( col ) IS NOT NULL.`,
  `SELECT SINGLE col INTO @lv FROM ztab CONNECTION (lv_con) WHERE col = @lv.`,

  `SELECT SINGLE * FROM t100 WHERE 'A' = t100~arbgb INTO @DATA(sdf).`,

  `SELECT
     abs( cast( wrbtr as fltp ) / cast( menge as fltp ) ) as price
     FROM sdfsdf
     INTO TABLE @sdf.`,

  `SELECT FROM table
      FIELDS SUM( qty )
      WHERE foo <> 'A'
      INTO @DATA(total).`,

  `SELECT vbelv, posnv,
    SUM( CASE vbtyp_n
       WHEN @zif=>ord
       THEN rfmng
       WHEN @zif=>ret
       THEN field
       ELSE 0
       END ) AS qty
     FROM vbfa
     WHERE vbelv EQ @ref
     GROUP BY vbelv, posnv
     INTO TABLE @DATA(lt_rows).`,

  `SELECT * FROM ztab APPENDING TABLE result
     FOR ALL ENTRIES IN tab
     WHERE matnr = tab-matnr
     %_HINTS HDB lv_hint.`,

  `SELECT b~/foo/bar, b~mc_name1
      FROM /foo/moo AS a
      INNER JOIN but000 AS b ON a~code = b~partner
      WHERE period IN @lr_uniqueid
      INTO TABLE @DATA(lt_tab).`,

  `SELECT COUNT(*) FROM /foo/bar AS A
      INNER JOIN moo AS B
        ON B~AABB = A~/foo/val
        INTO target
        WHERE B~SPRAS IN moo.`,

  `SELECT a~werks a~grund a~bwart a~matnr a~mblnr a~menge a~hwaer
    a~zeile a~dmbtr
             b~vkorg b~vtweg b~name1 b~stras b~pstlz b~ort01 b~land1
             b~regio
             c~mjahr c~bldat c~usnam
             d~meins
             e~ean11 e~mhdhb e~mhdlp
             f~zzges f~zset f~zrep f~zcat
             f~zsube
             g~zzav
        INTO CORRESPONDING FIELDS OF TABLE pt_masf
        FROM ( ( ( ( ( s584 AS a INNER JOIN t001w AS b ON a~werks = b~werks )
             INNER JOIN mkpf AS c ON a~mblnr = c~mblnr AND a~gjahr = c~mjahr )
             INNER JOIN mseg AS d ON a~mblnr = d~mblnr AND a~gjahr = d~mjahr AND a~zeile = d~zeile )
             INNER JOIN mara AS e ON a~matnr = e~matnr )
             INNER JOIN mvke AS f ON a~matnr = f~matnr AND b~vtweg =
             f~vtweg )
             LEFT OUTER JOIN s532 AS g ON a~ssour = g~ssour
                         AND a~vrsio = g~vrsio AND a~spmon = g~spmon
                         AND a~sptag = g~sptag AND a~spwoc = g~spwoc
                         AND a~spbup = g~spbup AND a~mblnr = g~mblnr
                         AND a~gjahr = g~mjahr AND a~budat = g~budat
                         AND a~zeile = g~zeile AND a~werks = g~werks
                         AND a~matnr = g~matnr AND a~bwart = g~bwart
                         AND a~grund = g~grund
       WHERE a~vrsio = '000'.`,

  `SELECT FROM I_Language
      FIELDS LanguageISOCode,
             \\_Text[ ONE TO ONE WHERE Language = @sy-langu ]-LanguageName
      ORDER BY LanguageISOCode
      INTO TABLE @DATA(languages).`,

  `SELECT
    FROM /foo/bar
    FIELDS (mv_sql_select)
    WHERE uuid = @mv__uuid
    AND \\_foo\\_bar-top IN @mt_top
    GROUP BY (mv_sql_group)
    INTO CORRESPONDING FIELDS OF TABLE @mt_result.`,

  `SELECT matnr,
               CASE @me->mode
                WHEN 'I' THEN 'I'
                WHEN 'D' THEN ' '
               END AS activity
        INTO TABLE @tab
        FROM ztab.`,

  `SELECT CAST( arbgb AS DATS ) AS foo FROM t100 INTO TABLE @DATA(sdf).`,
  `SELECT ( arbgb ) FROM t100 INTO TABLE @DATA(sdf).`,
  `SELECT ( arbgb ) AS bar FROM t100 INTO TABLE @DATA(sdf).`,
  `SELECT ( arbgb ), text AS bar FROM t100 INTO TABLE @DATA(sdf).`,
  `SELECT (lv_dyn(11)) FROM t100 INTO TABLE @DATA(sdf).`,
  `SELECT (lv_dyn+3(1)) FROM t100 INTO TABLE @DATA(sdf).`,
  `SELECT (lv_dyn+lv_off(lv_len)) FROM t100 INTO TABLE @DATA(sdf).`,
  `SELECT (go_obj->attr) FROM t100 INTO TABLE @DATA(sdf).`,
  `SELECT (ls_str-(lv_comp)) FROM t100 INTO TABLE @DATA(sdf).`,
  `SELECT DISTINCT 'I' AS sign, 'EQ' AS option, werks AS low
    FROM t001w
    APPENDING CORRESPONDING FIELDS OF TABLE @r_drive[]
    WHERE kunnr IN ( SELECT sdfsdf FROM ztab AS p
                       JOIN t001w AS t ON t~kunnr = p~sdfsdf ).`,

  `SELECT ( zzfoo && zzbar && 'XX' && zzmoo ) AS fieldname
    INTO TABLE @tab
    FROM ztab
    WHERE field = '01'
    ORDER BY field2.`,

  `SELECT name INTO TABLE @data(lt_icon) FROM icon WHERE ( name = 'sdf' ) ORDER BY name.`,

  `SELECT @( foo-head-bar-boo ) AS sdfsd,
     wakh~aktnr         AS moo
     FROM wakh
     WHERE wakh~aktnr IN @lr_aktnr
     INTO TABLE @tab.`,

  `SELECT DISTINCT knvp~kunn2 kna1~name1
  INTO TABLE out
  FROM knvp
  INNER JOIN *knvp
  ON knvp~kunnr = *knvp~kunnr
  AND *knvp~parvw = 'RG'
  INNER JOIN kna1
  ON kna1~kunnr = *knvp~kunn2
  WHERE knvp~parvw = 'RE'
  AND knvp~kunnr NE knvp~kunn2.`,

  `SELECT *
    FROM /foo/bar
    WHERE right( field, 12 ) IN @bar
    AND status = 'E'
    INTO TABLE @tab
    UP TO @pack_size ROWS.`,

  `SELECT DISTINCT ( a~matnr ),( a~werks ), a~mmsta, a~lgfsb
    INTO TABLE @pt_alv
    FROM marc AS a INNER JOIN zfoobar AS b
                           ON b~werks = a~werks
    WHERE a~matnr IN @s_matnr
      AND a~werks IN @s_cedi
      AND a~mmsta IN @s_mmsta
      AND a~lgfsb = @space.`,

  `SELECT CAST( CASE T1~_DATAAGING WHEN '00000000' THEN ' ' ELSE 'X' END AS CHAR ) AS XARCH FROM BSEG AS T1 INTO TABLE @DATA(lt_result).`,
  `SELECT CAST( CASE T1~FKBER_LONG WHEN ' ' THEN T1~FKBER ELSE T1~FKBER_LONG END AS CHAR ) AS FKBER ` +
  ` FROM BSEG AS T1 INTO TABLE @DATA(lt_result).`,
  `SELECT CASE col WHEN @abap_true THEN ( ' ' ) ELSE ( 'X' ) END AS flag FROM ztab INTO TABLE @DATA(lt_r).`,
  `SELECT CASE col WHEN '1' THEN ( 'Y' ) WHEN '0' THEN ( 'N' ) ELSE ( ' ' ) END AS val FROM ztab INTO TABLE @DATA(lt_r).`,
  `SELECT @class_name=>const_attr AS rec FROM ztab INTO TABLE @DATA(lt_r).`,
  `SELECT col FROM ztab WHERE col = @class_name=>const_attr INTO TABLE @DATA(lt_r).`,
  `SELECT col FROM ztab WHERE NOT col LIKE '/prefix_pattern' INTO TABLE @DATA(lt_r).`,
  `SELECT COUNT(*) FROM (tab) CLIENT SPECIFIED CONNECTION (foo-bar) BYPASSING BUFFER WHERE (lt_where).`,
  // missing spaces at host expressions and comma separated field lists, reported by parser_missing_space
  `SELECT SINGLE objnr FROM jest WHERE objnr = @('OR' && lv_obj(12) ) INTO @DATA(ls_row).`,
  `SELECT SINGLE objnr FROM jest WHERE objnr = @( 'OR' && lv_obj(12) ) INTO @DATA(ls_row).`,
  `SELECT a~f1,a~f2,( a~f1 && a~f2 ) AS combined INTO TABLE @DATA(lt_tab) FROM t1 AS a.`,
  `SELECT a~f1,a~f2, ( a~f1 && a~f2 ) AS combined INTO TABLE @DATA(lt_tab) FROM t1 AS a.`,
];


statementType(tests, "SELECT", Statements.Select);

statementType([
  `SELECT * BYPASSING BUFFER FROM ztab INTO TABLE @DATA(lt_r) WHERE col = @lv_v.`,
  `SELECT f1 BYPASSING BUFFER FROM ztab INTO TABLE @DATA(lt_r).`,
  `SELECT SINGLE * BYPASSING BUFFER FROM ztab INTO @wa WHERE col = @lv_v.`,
  `SELECT * FROM ztab BYPASSING BUFFER INTO TABLE @DATA(lt_r) WHERE col = @lv_v.`,
  `SELECT * FROM ztab BYPASSING BUFFER WHERE col = @lv_v INTO TABLE @DATA(lt_r).`,
  `SELECT * FROM ztab BYPASSING BUFFER INTO TABLE @DATA(lt_r) ORDER BY col.`,
  `SELECT * FROM ztab BYPASSING BUFFER FOR ALL ENTRIES IN @lt_fae WHERE col = @lt_fae-col INTO TABLE @DATA(lt_r).`,
  `SELECT * FROM ztab CLIENT SPECIFIED BYPASSING BUFFER INTO TABLE @DATA(lt_r) WHERE col = @lv_v.`,
  `SELECT * FROM ztab CLIENT SPECIFIED BYPASSING BUFFER WHERE col = @lv_v INTO TABLE @DATA(lt_r).`,
  `SELECT * FROM ztab INTO TABLE @DATA(lt_r) BYPASSING BUFFER WHERE col = @lv_v.`,
  `SELECT * FROM ztab INTO TABLE @DATA(lt_r) BYPASSING BUFFER ORDER BY col.`,
  `SELECT * FROM ztab INTO CORRESPONDING FIELDS OF TABLE @lt_r BYPASSING BUFFER WHERE col = @lv_v.`,
  `SELECT * FROM ztab UP TO 10 ROWS BYPASSING BUFFER INTO TABLE @DATA(lt_r).`,
  `SELECT * FROM ztab UP TO 10 ROWS BYPASSING BUFFER WHERE col = @lv_v INTO TABLE @DATA(lt_r).`,
  `SELECT * FROM ztab CLIENT SPECIFIED BYPASSING BUFFER UP TO 10 ROWS WHERE col = @lv_v INTO TABLE @DATA(lt_r).`,
  `SELECT * UP TO 10 ROWS INTO TABLE @DATA(lt_r) BYPASSING BUFFER FROM ztab WHERE col = @lv_v.`,
  `SELECT * UP TO 10 ROWS APPENDING CORRESPONDING FIELDS OF TABLE @lt_r BYPASSING BUFFER FROM ztab WHERE col = @lv_v.`,
  `SELECT * INTO CORRESPONDING FIELDS OF TABLE @lt_r BYPASSING BUFFER FROM ztab INNER JOIN ztab2 ON ztab~k = ztab2~k WHERE ztab~col = @lv_v.`,
  `SELECT col INTO CORRESPONDING FIELDS OF TABLE @lt_r BYPASSING BUFFER FROM ztab FOR ALL ENTRIES IN @lt_fae WHERE col = @lt_fae-col.`,
  `SELECT * FROM ztab CONNECTION (lv_con) UP TO 10 ROWS INTO TABLE @DATA(lt_r) BYPASSING BUFFER WHERE col = @lv_v.`,
  `SELECT * FROM ztab CONNECTION (lv_con) UP TO 10 ROWS APPENDING CORRESPONDING FIELDS OF TABLE @lt_r BYPASSING BUFFER WHERE col = @lv_v.`,
], "SELECT BYPASSING BUFFER positional variants", Statements.Select);

const versions = [
  {abap: "SELECT field, uuid( ) AS uuid FROM table INTO TABLE @DATA(result).", rel: Release.v754},
  {abap: "SELECT SINGLE abs( field ) FROM ztable INTO @DATA(sdfsd).", rel: Release.v740sp05},
  {abap: `SELECT FROM ztable
    FIELDS
    CASE status
      WHEN '1' THEN '2'
      ELSE '3'
    END
  INTO TABLE @DATA(sdfsd).`, rel: Release.v750},
  {abap: `SELECT field1, field2, division( 0, 1, 2 ) AS r1, division( 100, 2, 2 ) AS r2, division( -100, 5, 0 ) AS r3 FROM ztable INTO TABLE @DATA(result).`, rel: Release.v751},
  {abap: `SELECT field1, division( field2, 2, 2 ) AS r1, division( field2, -5, 1 ) AS r2 FROM ztable INTO TABLE @DATA(result).`, rel: Release.v751},
  {abap: `SELECT field1, division( 100, field2, 2 ) AS r1 FROM ztable WHERE field3 = @lv_val INTO TABLE @DATA(result).`, rel: Release.v751},
  {abap: `SELECT t1~field1, t1~field2, division( t1~field3, t2~field3, 2 ) AS ratio FROM ztable AS t1 INNER JOIN ztable2 AS t2 ON t1~field1 = t2~field1 ORDER BY t1~field1 INTO TABLE @DATA(result).`, rel: Release.v751},
  {abap: `SELECT t1~field1, division( t1~field2, t2~field2, 2 ) AS d FROM ztable AS t1 LEFT OUTER JOIN ztable2 AS t2 ON t1~field1 = t2~field1 WHERE division( t1~field2, t2~field2, 2 ) IS NOT NULL INTO TABLE @DATA(result).`, rel: Release.v751},
  {abap: `SELECT t1~field1, division( t1~field2, t2~field2, 2 ) AS d FROM ztable AS t1 LEFT OUTER JOIN ztable2 AS t2 ON t1~field1 = t2~field1 WHERE division( t1~field2, t2~field2, 2 ) IS NULL INTO TABLE @DATA(result).`, rel: Release.v751},
  {abap: `SELECT col FROM ztab USING CLIENT @lv_mandt INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
  {abap: `SELECT col FROM ztab ORDER BY col INTO TABLE @DATA(lt_r) UP TO 10 ROWS OFFSET @lv_off.`, rel: Release.v751},
  {abap: `SELECT col1 + col2 AS first , COUNT(*) AS second FROM ztab GROUP BY col1 + col2 ORDER BY first INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
  {abap: `SELECT - col AS neg , COUNT(*) AS cnt FROM ztab GROUP BY - col INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
  {abap: `SELECT CASE WHEN col = 0 THEN 0 WHEN col IS NOT NULL THEN 1 END AS grp , COUNT(*) FROM ztab GROUP BY CASE WHEN col = 0 THEN 0 WHEN col IS NOT NULL THEN 1 END INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
  {abap: `SELECT 1 + CASE WHEN col < 2 THEN 1 END AS grp , COUNT(*) FROM ztab GROUP BY 1 + CASE WHEN col < 2 THEN 1 END INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
  {abap: `SELECT col FROM ztab GROUP BY REPLACE( CONCAT( col , col2 ) , col3 , col4 ) INTO TABLE @DATA(lt_r).`, rel: Release.v750},
  {abap: `SELECT col1 + col2 AS first , col3 , COUNT(*) AS cnt FROM ztab GROUP BY col1 + col2 , col3 INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
  {abap: `SELECT - col AS neg , col2 , COUNT(*) AS cnt FROM ztab GROUP BY - col , col2 INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
  {abap: `SELECT @lv_const AS c , col , COUNT(*) AS cnt FROM ztab GROUP BY @lv_const , col INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
];

statementVersion(versions, "SELECT", Statements.Select);

statementVersionOk([
  {abap: `SELECT * FROM ztab1 \\_assoc1 AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v740sp05},
  {abap: `SELECT * FROM ztab1\\_assoc1 AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v740sp05},
  {abap: `SELECT * FROM ztab1 \\_assoc1 \\_assoc2 AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v740sp05},
  {abap: `SELECT * FROM ztab1( col1 = 'AB', col2 = 3 ) \\_assoc1 AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1( col1 = 'AB', col2 = 3 ) AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1\\_assoc1( col1 = 'AB', col2 = 3 ) AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ col4 = @sy-uname ] AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ WHERE col4 = @sy-uname ] AS r INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ INNER ] AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ LEFT OUTER ] AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ RIGHT OUTER ] AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ ONE TO ONE ] AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ MANY TO ONE ] AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ ONE TO MANY ] AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ MANY TO MANY ] AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ EXACT ONE TO ONE ] AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ INNER WHERE col4 = @sy-uname ] AS r INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ LEFT OUTER WHERE col4 = @sy-uname ] AS r INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ ONE TO ONE WHERE col4 = @sy-uname ] AS r INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ MANY TO ONE WHERE col4 = @sy-uname ] AS r INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ EXACT ONE TO ONE WHERE col4 = @sy-uname ] AS r INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ INNER ONE TO MANY ] AS r INTO TABLE @result.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ LEFT OUTER ONE TO MANY ] AS r INTO TABLE @result.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ RIGHT OUTER ONE TO ONE ] AS r INTO TABLE @result.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ INNER MANY TO MANY WHERE col4 = @sy-uname ] AS r INTO TABLE @result.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ LEFT OUTER EXACT ONE TO ONE ] AS r INTO TABLE @result.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab1 \\_assoc1[ ONE TO EXACT ONE ] AS r INTO TABLE @result.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab1 \\_assoc1( col1 = 'AB', col2 = 3 )[ key1 < 3 ] AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1( col1 = 'AB', col2 = 3 ) \\_assoc1( col1 = 'CD', col2 = 1729 ) AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1( col1 = 'AB', col2 = 3 ) \\_assoc1( col1 = 'CD', col2 = 1728 )[ key1 < 3 ] AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1( col1 = 'AB', col2 = 3 ) \\_assoc1( col1 = 'CD', col2 = 3 )[ key1 < 3 ] \\_assoc2( col1 = @lv_qr, col2 = 2 ) AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT \\_assoc1-col FROM ztab1 INTO TABLE @r.`, rel: Release.v740sp05},
  {abap: `SELECT t1~\\_assoc1-col FROM ztab1 AS t1 INTO TABLE @r.`, rel: Release.v740sp05},
  {abap: `SELECT \\_assoc1\\_assoc2-col FROM ztab1 INTO TABLE @r.`, rel: Release.v740sp05},
  {abap: `SELECT \\_assoc1-col AS c FROM ztab1 INTO TABLE @r.`, rel: Release.v740sp05},
  {abap: `SELECT \\_assoc1[ key1 < 3 ]-col FROM ztab1 INTO TABLE @r.`, rel: Release.v751},
  {abap: `SELECT \\_assoc1[ WHERE key1 < 3 ]-col FROM ztab1 INTO TABLE @r.`, rel: Release.v751},
  {abap: `SELECT \\_assoc1[ INNER ]-col FROM ztab1 INTO TABLE @r.`, rel: Release.v751},
  {abap: `SELECT \\_assoc1[ LEFT OUTER ]-col FROM ztab1 INTO TABLE @r.`, rel: Release.v751},
  {abap: `SELECT \\_assoc1[ ONE TO ONE ]-col FROM ztab1 INTO TABLE @r.`, rel: Release.v751},
  {abap: `SELECT \\_assoc1[ MANY TO ONE ]-col FROM ztab1 INTO TABLE @r.`, rel: Release.v751},
  {abap: `SELECT \\_assoc1[ INNER WHERE key1 < 3 ]-col FROM ztab1 INTO TABLE @r.`, rel: Release.v751},
  {abap: `SELECT \\_assoc1[ LEFT OUTER WHERE key1 < 3 ]-col FROM ztab1 INTO TABLE @r.`, rel: Release.v751},
  {abap: `SELECT \\_assoc1[ ONE TO ONE WHERE key1 < 3 ]-col FROM ztab1 INTO TABLE @r.`, rel: Release.v751},
  {abap: `SELECT \\_assoc1( col1 = 'AB' )[ key1 < 3 ]-col FROM ztab1 INTO TABLE @r.`, rel: Release.v751},
  {abap: `SELECT t1~\\_assoc1\\_assoc2-col FROM ztab1 AS t1 INTO TABLE @r.`, rel: Release.v740sp05},
  {abap: `SELECT /foo/t1~\\_assoc-col FROM /foo/ztab AS /foo/t1 INTO TABLE @r.`, rel: Release.v740sp05},
  {abap: `SELECT /foo/t1~\\_assoc[ key1 < 3 ]-col FROM /foo/ztab AS /foo/t1 INTO TABLE @r.`, rel: Release.v751},
  {abap: `SELECT t1~key1 AS k1 FROM ztab1 AS t1 WHERE t1~col4 = @sy-uname AND key1 = ( SELECT key1 FROM ztab1 AS t2 WHERE t1~\\_assoc1-key1 = t2~key1 ) INTO TABLE @lt_result.`, rel: Release.v750},
  {abap: `SELECT count(*) AS cnt FROM ztab1 AS t1 WHERE key1 < 8877 GROUP BY t1~\\_assoc1-key1 HAVING count(*) > 0 INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
  {abap: `SELECT gla, \\_skat-txt50, indi FROM /foo/bar WHERE indi = @abap_false AND \\_skat-spras = @sy-langu ORDER BY gla ASCENDING INTO TABLE @lt.`, rel: Release.v740sp05},
  {abap: `SELECT FROM zcds FIELDS col1, \\_Text[ ONE TO ONE WHERE Language = @sy-langu ]-LanguageName ORDER BY col1 INTO TABLE @DATA(languages).`, rel: Release.v751},
  {abap: `SELECT FROM /foo/bar FIELDS (mv_sql_select) WHERE uuid = @mv__uuid AND \\_foo\\_bar-top IN @mt_top GROUP BY (mv_sql_group) INTO CORRESPONDING FIELDS OF TABLE @mt_result.`, rel: Release.v750},
  {abap: `SELECT Status, \\_Text-ShortText FROM zi_status WHERE \\_Text-Language = 'E' AND Status IN ( @lv_next, @ls_curr-Status ) INTO TABLE @DATA(lt_texts).`, rel: Release.v740sp05},
  {abap: `SELECT SINGLE Status FROM zi_status WHERE \\_Text-Language = 'E' INTO @DATA(ls_text).`, rel: Release.v740sp05},
  {abap: `SELECT * FROM ztab1 \\_assoc1 WHERE \\_assoc2-col = 'E' INTO TABLE @DATA(lt).`, rel: Release.v740sp05},
  {abap: `SELECT Status FROM zi_status WHERE \\_Text[ ONE TO ONE ]-Language = 'E' INTO TABLE @DATA(lt_texts).`, rel: Release.v751},
], "SELECT association path expressions", Statements.Select);

statementVersionFail([
  {abap: `SELECT * FROM ztab1 \\_assoc1 ( col1 = 'AB' ) AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1\\_assoc1 ( col1 = 'AB' ) AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1( col1 = 'AB' ) \\_assoc1 ( col2 = @lv ) AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1 [ col4 = @sy-uname ] AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1\\_assoc1 [ col4 = @sy-uname ] AS r WHERE col4 = @sy-uname INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT * FROM ztab1 \\_assoc1( col1 = 'AB' ) [ col4 = @sy-uname ] AS r INTO TABLE @result.`, rel: Release.v751},
  {abap: `SELECT t1~key1 FROM ztab1 AS t1 WHERE t1~ \\_assoc1-key1 = 5 INTO TABLE @r.`, rel: Release.v740sp05},
  {abap: `SELECT count(*) AS cnt FROM ztab1 AS t1 WHERE x = 1 GROUP BY t1~ \\_assoc1-key1 INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
  {abap: `SELECT \\_assoc1 [ key1 < 3 ]-col FROM ztab1 INTO TABLE @r.`, rel: Release.v751},
], "SELECT association path invalid spacing");

statementVersionOk([
  {abap: "SELECT * FROM @lt_fields AS fields INTO TABLE @DATA(result).", rel: Version.OpenABAP},
], "SELECT FROM internal table", Statements.Select);

statementVersionOk([
  {abap: "SELECT ( 'F' && b~code ) AS code FROM ztab AS b INTO TABLE @DATA(result).", rel: Version.OpenABAP},
  {abap: "SELECT b~amount * 2 AS amount FROM ztab AS b INTO TABLE @DATA(result).", rel: Version.OpenABAP},
  {abap: "SELECT b~material, ( b~amount + b~fee ) * 2 AS total FROM ztab AS b INTO TABLE @DATA(result).", rel: Version.OpenABAP},
  {abap: "SELECT b~material, SUM( b~amount ) + SUM( b~fee ) AS total FROM ztab AS b GROUP BY b~material INTO TABLE @DATA(result).", rel: Version.OpenABAP},
], "SELECT field arithmetic and concatenation, open-abap", Statements.Select);

statementVersionOk([
  {abap: `SELECT DISTINCT @zif_const=>sign_include AS sign,
      @zif_const=>option_equal AS option,
      field1 AS low,
      CAST( @space AS CHAR( 4 ) ) AS high
    FROM zsource AS src
    WHERE field1 IN @ir_field1
      AND EXISTS ( SELECT MAX( datefield ) FROM zevents
                   WHERE field1 = src~field1
                   HAVING MAX( datefield ) < @sy-datum )
    INTO TABLE @rt_range.`, rel: Version.OpenABAP},
], "SELECT host constants, CAST and EXISTS subquery with HAVING, open-abap", Statements.Select);

statementType([
  "SELECT CAST( object_id AS CHAR( @lc_i_10 ) ) AS low FROM toa01 INTO TABLE @DATA(lt).",
  "SELECT CAST( object_id AS CHAR( @zif_const=>len ) ) AS low FROM toa01 INTO TABLE @DATA(lt).",
  "SELECT CAST( object_id AS NUMC( @lc_len ) ) AS low FROM toa01 INTO TABLE @DATA(lt).",
  "SELECT CAST( amount AS DEC( @lc_len, @lc_dec ) ) AS a FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( amount AS DEC( 13, @lc_dec ) ) AS a FROM ztab INTO TABLE @DATA(lt).",
  `SELECT 'I' AS sign,
          'EQ' AS option,
          CAST( object_id AS CHAR( @lc_i_10 ) ) AS low,
          '0000000000' AS high
     FROM toa01
     WHERE ar_date IN @iv_rg_ar_date
     INTO TABLE @DATA(lt_rg_toa01_tknum).`,
], "SELECT CAST length and decimals as host constant", Statements.Select);

statementType([
  "SELECT CAST( amount AS CURR( 13, 2 ) ) AS a FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( amount AS QUAN( @lc_len, @lc_dec ) ) AS a FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( amount AS CURR ) AS a FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( amount AS DEC( 13 ) ) AS a FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( amount AS QUAN( 13 ) ) AS a FROM ztab INTO TABLE @DATA(lt).",
], "SELECT CAST currency and quantity", Statements.Select);

statementType([
  "SELECT CAST( f AS TIMS ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS DATN ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS TIMN ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS UTCL ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS D16N ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS D34N ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS CLNT ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS LANG ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS CUKY ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS RAW ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS STRING ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS SSTRING ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS SSTRING( 20 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS SSTRING( @lc_len ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS UNIT ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS UNIT( 3 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS unit( 2 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS UNIT( @lc_len ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS CHAR( @( 2 ) ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS DEC( @( lc_len ),@( 2 ) ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS DEC( 10,@lc_dec ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
], "SELECT CAST, the other target types", Statements.Select);

statementExpectFail([
  "SELECT CAST( f AS TIMS( 6 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS CLNT( 3 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS LANG( 1 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS CUKY( 5 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS D16N( 16 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS D34N( 34 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS RAW( 10 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS STRING( 10 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS SSTRING( 20,2 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS UNIT( 3,0 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS UNIT( ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS ACCP ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS D16D ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS DECFLOAT34 ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS RAWSTRING ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS SSTR ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS LCHR( 300 ) ) AS p FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( f AS UTCLONG ) AS p FROM ztab INTO TABLE @DATA(lt).",
], "SELECT CAST, types that are no target and types without a length");

statementExpectFail([
  "SELECT CAST( amount AS CURR( 13, ) ) AS a FROM ztab INTO TABLE @DATA(lt).",
  "SELECT CAST( amount AS QUAN( lc_len ) ) AS a FROM ztab INTO TABLE @DATA(lt).",
], "SELECT CAST currency and quantity, invalid precision");

statementExpectFail([
  "SELECT CAST( object_id AS CHAR( lc_i_10 ) ) AS low FROM toa01 INTO TABLE @DATA(lt).",
], "SELECT CAST length, host constant requires @");

const windowVersions = [
  {abap: `SELECT company, category, item, price, row_number( ) over( ) AS rn FROM @ztable AS t ORDER BY rn INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT company, category, item, price, rank( ) over( order by price descending ) AS rnk FROM @ztable AS t ORDER BY rnk, company, category, item INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT company, category, item, price, dense_rank( ) over( order by price descending ) AS dr FROM @ztable AS t ORDER BY dr, company, category, item INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, row_number( ) over( order by field1, field2, field3 ) AS rn FROM @ztable AS t ORDER BY field3, field2, field1 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, row_number( ) over( partition by field1 order by field4, field3 ) AS rn FROM @ztable AS t ORDER BY field3, field2, field1 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, row_number( ) over( partition by field2, field1 order by field4, field3 ) AS rn FROM @ztable AS t ORDER BY field3, field2, field1 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, rank( ) over( partition by field1 order by field4 descending ) AS rnk FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, rank( ) over( partition by field2, field1 order by field4 descending ) AS rnk FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, dense_rank( ) over( partition by field2, field1 order by field4 descending ) AS dr FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, count(*) over( ) AS cnt FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, count(*) over( partition by field1 ) AS cnt FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, count(*) over( partition by field1, field2 ) AS cnt FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, count(*) over( partition by field1, field2 order by field4 ) AS cnt FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, sum( field4 ) over( ) AS s FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, sum( field4 ) over( partition by field1, field2 ) AS s FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, sum( field4 ) over( partition by field1, field2 order by field4 ) AS s FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, min( field4 ) over( ) AS m FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, min( field4 ) over( partition by field1, field2 ) AS m FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, min( field4 ) over( partition by field1, field2 order by field3 ) AS m FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, max( field4 ) over( ) AS m FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, max( field4 ) over( partition by field1, field2 ) AS m FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, max( field4 ) over( partition by field1, field2 order by field3 ) AS m FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT AVG( field1 AS DEC( 15, 2 ) ) AS a FROM ztable INTO @DATA(result).`, rel: Release.v751},
  {abap: `SELECT AVG( field1 AS CURR( 15, 2 ) ) AS a FROM ztable INTO @DATA(result).`, rel: Release.v751},
  {abap: `SELECT AVG( field1 AS QUAN( 15, 2 ) ) AS a FROM ztable INTO @DATA(result).`, rel: Release.v751},
  {abap: `SELECT AVG( field1 AS D16N ) AS a FROM ztable INTO @DATA(result).`, rel: Release.v751},
  {abap: `SELECT AVG( field1 AS D34N ) AS a FROM ztable INTO @DATA(result).`, rel: Release.v751},
  {abap: `SELECT AVG( field1 AS FLTP ) AS a FROM ztable INTO @DATA(result).`, rel: Release.v751},
  {abap: `SELECT AVG( DISTINCT field1 AS DEC( 10, 3 ) ) AS a FROM ztable INTO @DATA(result).`, rel: Release.v751},
  {abap: `SELECT field1, field2, field3, field4, avg( field4 as dec( 31, 2 ) ) over( ) AS a FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, avg( field4 as dec( 31, 2 ) ) over( partition by field1, field2 ) AS a FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, avg( field4 as dec( 31, 2 ) ) over( partition by field1, field2 order by field3 ) AS a FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, avg( field4 as curr( 15, 2 ) ) over( ) AS a FROM @ztable AS t ORDER BY field1 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, avg( field4 as quan( 15, 2 ) ) over( ) AS a FROM @ztable AS t ORDER BY field1 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, avg( field4 as d16n ) over( ) AS a FROM @ztable AS t ORDER BY field1 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, avg( field4 as d34n ) over( ) AS a FROM @ztable AS t ORDER BY field1 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, avg( field4 as fltp ) over( ) AS a FROM @ztable AS t ORDER BY field1 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, case when avg( field4 ) over( ) > @lv_val then 1 else 0 end AS flag FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, count( field4 ) over( ) AS cnt FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, count( field4 ) over( partition by field1 ) AS cnt FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, field3, field4, count( field4 ) over( partition by field1, field2 ) AS cnt FROM @ztable AS t ORDER BY field1, field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, sum( field4 ) AS s1, sum( sum( field4 ) ) over( partition by field1 ) AS s2 FROM @ztable AS t GROUP BY field1, field2 ORDER BY field1, field2 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT field1, field2, division( sum( field4 ), sum( sum( field4 ) ) over( partition by field1 ), 2 ) AS d FROM @ztable AS t GROUP BY field1, field2 ORDER BY field1, field2 INTO TABLE @DATA(result).`, rel: Release.v757},
];

statementVersionOk(windowVersions, "SELECT", Statements.Select);

const frameVersions = [
  {abap: `SELECT FROM ztable FIELDS sum( field1 ) over( partition by field2 order by field3 rows between unbounded preceding and unbounded following ) WHERE field4 = @lv_val ORDER BY field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT FROM ztable FIELDS sum( field1 ) over( partition by field2 order by field3 rows between unbounded preceding and 2 following ) WHERE field4 = @lv_val ORDER BY field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT FROM ztable FIELDS sum( field1 ) over( partition by field2 order by field3 rows between unbounded preceding and 1 following ) WHERE field4 = @lv_val ORDER BY field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT FROM ztable FIELDS sum( field1 ) over( partition by field2 order by field3 rows between unbounded preceding and 0 following ) WHERE field4 = @lv_val ORDER BY field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT FROM ztable FIELDS sum( field1 ) over( partition by field2 order by field3 rows between unbounded preceding and current row ) WHERE field4 = @lv_val ORDER BY field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT FROM ztable FIELDS coalesce( sum( field1 ) over( partition by field2 order by field3 rows between 1 following and 2 following ), 1728 ) WHERE field4 = @lv_val ORDER BY field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT FROM ztable FIELDS coalesce( sum( field1 ) over( partition by field2 order by field3 rows between 1 preceding and 2 following ), 1728 ) WHERE field4 = @lv_val ORDER BY field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT FROM ztable FIELDS coalesce( sum( field1 ) over( partition by field2 order by field3 rows between 2 preceding and 1 preceding ), 1728 ) WHERE field4 = @lv_val ORDER BY field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT FROM ztable FIELDS coalesce( sum( field1 ) over( partition by field2 order by field3 rows between 2 preceding and unbounded following ), 1728 ) WHERE field4 = @lv_val ORDER BY field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT FROM ztable FIELDS coalesce( sum( field1 ) over( partition by field2 order by field3 rows between current row and unbounded following ), 1728 ) WHERE field4 = @lv_val ORDER BY field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT FROM ztable FIELDS coalesce( sum( field1 ) over( partition by field2 order by field3 rows between 1 following and unbounded following ), 1728 ) WHERE field4 = @lv_val ORDER BY field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT FROM ztable FIELDS coalesce( avg( field1 as dec( 16, 2 ) ) over( partition by field2 order by field3 rows between 1 following and unbounded following ), 1728 ) WHERE field4 = @lv_val ORDER BY field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
  {abap: `SELECT FROM ztable FIELDS coalesce( avg( field1 as d34n ) over( partition by field2 order by field3 rows between 1 following and unbounded following ), 1728 ) WHERE field4 = @lv_val ORDER BY field2, field3 INTO TABLE @DATA(result).`, rel: Release.v757},
];

statementVersionOk(frameVersions, "SELECT", Statements.Select);

const aggArgExprVersions = [
  {abap: `SELECT SINGLE SUM( field1 + field2 ) FROM ztable INTO @DATA(result).`, rel: Release.v740sp08},
  {abap: `SELECT SINGLE SUM( field1 - field2 ) FROM ztable INTO @DATA(result).`, rel: Release.v740sp08},
  {abap: `SELECT SINGLE SUM( field1 * field2 ) FROM ztable INTO @DATA(result).`, rel: Release.v740sp08},
  {abap: `SELECT SINGLE MIN( field1 + 1 ) FROM ztable INTO @DATA(result).`, rel: Release.v740sp08},
  {abap: `SELECT SINGLE MAX( field1 + field2 ) FROM ztable INTO @DATA(result).`, rel: Release.v740sp08},
  {abap: `SELECT SINGLE AVG( field1 + field2 ) FROM ztable INTO @DATA(result).`, rel: Release.v740sp08},
  {abap: `SELECT SINGLE COUNT( DISTINCT field1 + field2 ) FROM ztable INTO @DATA(result).`, rel: Release.v740sp08},
  {abap: `SELECT SINGLE SUM( field1 + @lv_offset ) FROM ztable INTO @DATA(result).`, rel: Release.v740sp08},
  {abap: `SELECT SINGLE SUM( CASE WHEN field1 > 0 THEN field1 ELSE 0 END ) FROM ztable INTO @DATA(result).`, rel: Release.v740sp08},
  {abap: `SELECT SINGLE SUM( CASE WHEN field1 > 0 THEN field1 ELSE - field1 END ) FROM ztable INTO @DATA(result).`, rel: Release.v740sp08},
  {abap: `SELECT - col AS neg , col FROM ztab INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
];

statementVersionOk(aggArgExprVersions, "SELECT", Statements.Select);

const aggInArithVersions = [
  {abap: `SELECT SINGLE 1 + SUM( field1 ) FROM ztable INTO @DATA(result).`, rel: Release.v754},
  {abap: `SELECT SINGLE SUM( field1 ) + SUM( field2 ) FROM ztable INTO @DATA(result).`, rel: Release.v754},
  {abap: `SELECT SINGLE SUM( field1 ) * 2 FROM ztable INTO @DATA(result).`, rel: Release.v754},
  {abap: `SELECT SINGLE CASE WHEN field1 > 0 THEN SUM( field1 ) ELSE 0 END FROM ztable INTO @DATA(result).`, rel: Release.v754},
];

statementVersionOk(aggInArithVersions, "SELECT", Statements.Select);

const versionsFail = [
  {abap: `SELECT * INTO TABLE lt_but000
  FROM but000
  WHERE  but000~partner IN ( '1000' , '2000' , '3000' ).`, rel: Release.v702},
  // order by not possible for SELECT SINGLE
  {abap: `SELECT SINGLE *
  FROM vbak
  INTO @DATA(ls_vbak)
  ORDER BY vbeln.`, rel: Release.v750},
  // missing comma,
  {abap: `SELECT foo bar, moo
  FROM ztab INTO TABLE @DATA(tab)
  ORDER BY PRIMARY KEY.`, rel: Release.v750},
  {abap: `SELECT ( arbgb, text ) AS bar FROM t100 INTO TABLE @DATA(sdf).`, rel: Release.v750},
  {abap: `SELECT ( arbgb AS bar ) FROM t100 INTO TABLE @DATA(sdf).`, rel: Release.v750},
  {abap: `SELECT SINGLE SUM( field1 + field2 ) FROM ztable INTO @DATA(result).`, rel: Release.v740sp05},
  {abap: `SELECT SINGLE 1 + SUM( field1 ) FROM ztable INTO @DATA(result).`, rel: Release.v740sp08},
  {abap: "SELECT SUM( (l_field) ) INTO l_value FROM (l_table).", rel: Release.v702},
];

statementVersionFail(versionsFail, "SELECT");

// https://github.com/abaplint/abaplint/issues/3999
const subqueryInVersions = [
  {abap: `SELECT foo FROM bar INTO TABLE table WHERE foo IN ( SELECT foo FROM bar ).`, rel: Release.v702},
  {abap: `SELECT foo FROM bar INTO TABLE table WHERE foo NOT IN ( SELECT foo FROM bar WHERE foo = lv_val ).`, rel: Release.v702},
];

statementVersionOk(subqueryInVersions, "SELECT subquery in IN clause", Statements.Select);

const subqueryExistsVersions = [
  {abap: `SELECT foo FROM bar INTO TABLE lt WHERE EXISTS ( SELECT * FROM baz WHERE baz~foo = bar~foo ).`, rel: Release.v702},
  {abap: `SELECT AVG( b~kbetr ) AS kbetr FROM a670 AS a JOIN konp AS b ON a~knumh EQ b~knumh INTO @lv_kbetr WHERE a~kunnr IN ( SELECT kunnr FROM zrlx_c_can_rlx JOIN zrlx_c_can_pdv ON zrlx_c_can_rlx~canale_anag = zrlx_c_can_pdv~canale_anag JOIN t001w ON zrlx_c_can_pdv~pdv = t001w~werks WHERE canale_relex = @<mat_can>-canale_relex ) AND EXISTS ( SELECT 'X' FROM wlk1 WHERE filia = a~kunnr AND artnr = @<mat_can>-matnr ).`, rel: Release.v740sp05},
];

statementVersionOk(subqueryExistsVersions, "SELECT subquery in EXISTS clause", Statements.Select);

const correlatedMaxSubqueryVersions = [
  {abap: `SELECT *
  INTO TABLE lt_result
  FROM zmain_table AS a CLIENT SPECIFIED
  WHERE a~mandt   EQ sy-mandt
    AND a~comp    EQ p_comp
    AND a~plant   IN s_plant
    AND a~vendor  IN s_vendor
    AND a~material IN s_material
    AND a~channel IN s_channel
    AND a~version EQ
    ( SELECT MAX( version ) FROM zmain_table CLIENT SPECIFIED
      WHERE mandt    EQ sy-mandt
        AND comp     EQ p_comp
        AND plant    EQ a~plant
        AND vendor   EQ a~vendor
        AND material EQ a~material
        AND channel  EQ a~channel
        AND version  IN s_version ).`, rel: Release.v740sp08},
];

statementVersionOk(correlatedMaxSubqueryVersions, "SELECT correlated MAX subquery", Statements.Select);

const privilegedVersions = [
  {abap: `SELECT * FROM ztab WITH PRIVILEGED ACCESS INTO TABLE @DATA(lt).`, rel: Release.v752},
  {abap: `SELECT SINGLE * FROM ztab WITH PRIVILEGED ACCESS INTO @DATA(ls).`, rel: Release.v752},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(lt) PRIVILEGED ACCESS.`, rel: Release.v758},
  {abap: `SELECT SINGLE * FROM ztab INTO @DATA(ls) PRIVILEGED ACCESS.`, rel: Release.v758},
];

statementVersion(privilegedVersions, "SELECT privileged access", Statements.Select);

statementVersionOk([
  {abap: `SELECT * FROM ztab WITH PRIVILEGED ACCESS LEVEL @lv_lvl INTO TABLE @DATA(lt).`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
  {abap: `SELECT SINGLE * FROM ztab WITH PRIVILEGED ACCESS LEVEL @lv_lvl INTO @DATA(ls).`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(lt) PRIVILEGED ACCESS LEVEL @lv_lvl.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
], "SELECT PRIVILEGED ACCESS LEVEL", Statements.Select);

statementType([
  "SELECT * FROM ztab CONNECTION my_con INTO TABLE @DATA(lt).",
  "SELECT * FROM ztab CONNECTION (lv_con) INTO TABLE @DATA(lt).",
  "SELECT * FROM ztab CONNECTION 'R/3*MYCON' INTO TABLE @DATA(lt).",
  "SELECT col FROM ztab CONNECTION 'DEFAULT' WHERE col = @lv INTO TABLE @lt.",
], "SELECT CONNECTION text literal", Statements.Select);

const privilegedVersionsFail = [
  {abap: `SELECT * FROM ztab WITH PRIVILEGED ACCESS INTO TABLE @DATA(lt).`, rel: Release.v751},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(lt) PRIVILEGED ACCESS.`, rel: Release.v756},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(lt) PRIVILEGED ACCESS.`, rel: Release.v757},
];

statementVersionFail(privilegedVersionsFail, "SELECT privileged access");

const optionsVersions = [
  {abap: `SELECT count(*) FROM ztab1 INTO @DATA(cnt) OPTIONS USING ALL CLIENTS.`, rel: Release.v816},
  {abap: `SELECT count(*) FROM ztab INTO @DATA(wa) OPTIONS USING ALL CLIENTS.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab ORDER BY PRIMARY KEY INTO TABLE @DATA(res) OPTIONS USING ALL CLIENTS.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab ORDER BY PRIMARY KEY INTO TABLE @DATA(res) OPTIONS USING CLIENTS IN @lv_clients.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab ORDER BY PRIMARY KEY INTO TABLE @DATA(res) OPTIONS USING CLIENTS IN t000.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab ORDER BY PRIMARY KEY INTO TABLE @DATA(res) OPTIONS USING CLIENT '000'.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab ORDER BY PRIMARY KEY INTO TABLE @DATA(res) OPTIONS PRIVILEGED ACCESS.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab ORDER BY PRIMARY KEY INTO TABLE @DATA(res) OPTIONS BYPASSING BUFFER.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(res) OPTIONS CONNECTION foo.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(res) OPTIONS USING ALL CLIENTS PRIVILEGED ACCESS.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(res) OPTIONS USING ALL CLIENTS BYPASSING BUFFER.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(res) OPTIONS USING ALL CLIENTS CONNECTION foo.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(res) OPTIONS USING ALL CLIENTS PRIVILEGED ACCESS BYPASSING BUFFER.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(res) OPTIONS USING ALL CLIENTS PRIVILEGED ACCESS CONNECTION foo.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(res) OPTIONS USING ALL CLIENTS BYPASSING BUFFER CONNECTION foo.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(res) OPTIONS USING ALL CLIENTS PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION foo.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(res) OPTIONS PRIVILEGED ACCESS BYPASSING BUFFER.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(res) OPTIONS PRIVILEGED ACCESS CONNECTION foo.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(res) OPTIONS BYPASSING BUFFER CONNECTION foo.`, rel: Release.v816},
  {abap: `SELECT * FROM ztab INTO TABLE @DATA(res) OPTIONS PRIVILEGED ACCESS BYPASSING BUFFER CONNECTION foo.`, rel: Release.v816},
];

statementVersion(optionsVersions, "SELECT OPTIONS clause", Statements.Select);

const optionsVersionsFail = [
  {abap: `SELECT count(*) FROM ztab INTO @DATA(wa) OPTIONS USING ALL CLIENTS.`, rel: Release.v757},
];

statementVersionFail(optionsVersionsFail, "SELECT OPTIONS clause");

const intersectExceptVersions = [
  {abap: `SELECT zcol FROM ztab1 INTERSECT SELECT zcol FROM ztab2 INTO TABLE @DATA(res).`, rel: Release.v756},
  {abap: `SELECT zcol FROM ztab1 INTERSECT DISTINCT SELECT zcol FROM ztab2 INTO TABLE @DATA(res).`, rel: Release.v756},
  {abap: `SELECT zcol FROM ztab1 EXCEPT SELECT zcol FROM ztab2 INTO TABLE @DATA(res).`, rel: Release.v756},
  {abap: `SELECT zcol FROM ztab1 EXCEPT DISTINCT SELECT zcol FROM ztab2 INTO TABLE @DATA(res).`, rel: Release.v756},
];

statementVersion(intersectExceptVersions, "SELECT INTERSECT/EXCEPT", Statements.Select);

const intersectExceptVersionsFail = [
  {abap: `SELECT zcol FROM ztab1 INTERSECT SELECT zcol FROM ztab2 INTO TABLE @DATA(res).`, rel: Release.v755},
  {abap: `SELECT zcol FROM ztab1 EXCEPT SELECT zcol FROM ztab2 INTO TABLE @DATA(res).`, rel: Release.v755},
];

statementVersionFail(intersectExceptVersionsFail, "SELECT INTERSECT/EXCEPT");

const unionChainVersions = [
  {abap: `SELECT zcol FROM ztab UNION ALL SELECT zcol FROM ztab UNION SELECT zcol FROM ztab INTO TABLE @DATA(res).`, rel: Release.v750},
];

statementVersion(unionChainVersions, "SELECT UNION chains and parentheses", Statements.Select);

const unionChainVersionsFail = [
  {abap: `SELECT zcol FROM ztab UNION ALL SELECT zcol FROM ztab INTO TABLE @DATA(res).`, rel: Release.v740sp08},
];

statementVersionFail(unionChainVersionsFail, "SELECT UNION chains and parentheses");

const subselectSetOpLoopVersions = [
  {abap: `SELECT zcol FROM ztab WHERE EXISTS ( SELECT zcol FROM ztab UNION ( SELECT zcol FROM ztab UNION SELECT zcol FROM ztab GROUP BY zcol ) ) GROUP BY zcol INTO @wa.`, rel: Release.v750},
];

statementVersion(subselectSetOpLoopVersions, "SELECT subselect with UNION/parens (loop)", Statements.SelectLoop);

const subselectSetOpVersions = [
  {abap: `SELECT * FROM ztab WHERE zcol = ( ( SELECT zcol FROM ztab2 ) ) INTO TABLE @itab.`, rel: Release.v750},
  {abap: `SELECT * FROM ztab WHERE zcol = ( ( SELECT zcol FROM ztab2 ) UNION SELECT zcol FROM ztab2 ) INTO TABLE @itab.`, rel: Release.v750},
];

statementVersion(subselectSetOpVersions, "SELECT subselect with UNION/parens", Statements.Select);

statementVersionOk([
  {abap: `SELECT zcol FROM ztab WHERE EXISTS ( SELECT zcol FROM ztab UNION SELECT zcol FROM ztab UNION SELECT zcol FROM ztab ) INTO TABLE @lt.`, rel: Release.v750},
  {abap: `SELECT zcol FROM ztab WHERE zcol IN ( SELECT zcol FROM ztab UNION SELECT zcol FROM ztab UNION SELECT zcol FROM ztab ) INTO TABLE @lt.`, rel: Release.v750},
  {abap: `SELECT zcol FROM ztab WHERE EXISTS ( SELECT zcol FROM ztab INTERSECT SELECT zcol FROM ztab EXCEPT SELECT zcol FROM ztab ) INTO TABLE @lt.`, rel: Release.v756},
], "SELECT subquery set-op chain without inner parens", Statements.Select);

const unionClientVersions = [
  `SELECT f1 FROM ztab UNION ALL SELECT f1 FROM ztab USING CLIENT @mandt INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ztab USING CLIENT @mandt UNION ALL SELECT f1 FROM ztab INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ('ztab') UNION ALL SELECT f1 FROM ztab INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ztab UNION ALL SELECT f1 FROM ('ztab') INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ('ztab') UNION ALL SELECT f1 FROM ('ztab') USING CLIENT @mandt INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ('ztab') USING CLIENT @mandt UNION ALL SELECT f1 FROM ('ztab') INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ztab CLIENT SPECIFIED WHERE k = @sy-mandt UNION ALL SELECT f1 FROM ztab USING CLIENT @mandt INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ztab USING CLIENT @mandt UNION ALL SELECT f1 FROM ztab CLIENT SPECIFIED WHERE k = @sy-mandt INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ('ztab') CLIENT SPECIFIED WHERE k = @sy-mandt UNION ALL SELECT f1 FROM ztab INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ('ztab') CLIENT SPECIFIED WHERE k = @sy-mandt UNION ALL SELECT f1 FROM ztab USING CLIENT @mandt INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ('ztab') CLIENT SPECIFIED WHERE k = @sy-mandt UNION ALL SELECT f1 FROM ('ztab') USING CLIENT @mandt INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ztab CLIENT SPECIFIED WHERE k = @sy-mandt UNION ALL SELECT f1 FROM ('ztab') USING CLIENT @mandt INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ('ztab') USING CLIENT @mandt UNION ALL SELECT f1 FROM ('ztab') CLIENT SPECIFIED WHERE k = @curr INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ztab UNION ALL SELECT f1 FROM ztab UNION SELECT f1 FROM ztab INTO TABLE @DATA(res).`,
  `SELECT f1 AS int FROM ztab UNION SELECT f2 AS int FROM ztab ORDER BY int DESCENDING INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ztab UNION ( SELECT f1 FROM ztab UNION ALL SELECT f1 FROM ztab ) INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ztab UNION ALL ( SELECT f1 FROM ztab UNION SELECT f1 FROM ztab ) INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ztab UNION ( SELECT f1 FROM ztab ) ORDER BY f1 INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ztab UNION ALL ( SELECT f1 FROM ztab ) ORDER BY f1 DESCENDING INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ztab UNION SELECT f1 FROM ztab2 ORDER BY f1 INTO TABLE @DATA(res).`,
  `SELECT f1 FROM ztab UNION SELECT f2 FROM ztab2 GROUP BY f2 ORDER BY f2 INTO TABLE @DATA(res).`,
  `SELECT f1 , COUNT(*) AS cnt FROM ztab GROUP BY f1 UNION SELECT f1 , COUNT(*) AS cnt FROM ztab2 GROUP BY f1 ORDER BY f1 INTO TABLE @DATA(res).`,
];

statementType(unionClientVersions, "SELECT UNION CLIENT SPECIFIED / USING CLIENT / dynamic", Statements.Select);

statementVersion([
  {abap: `SELECT * FROM ztab CLIENT SPECIFIED t~mandt INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
  {abap: `SELECT * FROM ztab CLIENT SPECIFIED t~mandt WHERE col = @lv_v INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
  {abap: `SELECT * FROM ztab INNER JOIN ztab2 ON ztab~k = ztab2~k CLIENT SPECIFIED ztab~mandt , ztab2~mandt INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
  {abap: `SELECT * FROM ('ztab') CLIENT SPECIFIED (lv_cl) INTO CORRESPONDING FIELDS OF TABLE @lt_r.`, rel: Release.v740sp05},
  {abap: `SELECT * FROM ztab CLIENT SPECIFIED (lv_cl) WHERE col = @lv_v INTO TABLE @DATA(lt_r).`, rel: Release.v740sp05},
], "SELECT CLIENT SPECIFIED with column list or dynamic", Statements.Select);

statementVersionFail([
  {abap: `SELECT * FROM ztab CLIENT SPECIFIED t~mandt INTO TABLE @DATA(lt_r).`, rel: Release.v740sp02},
  {abap: `SELECT * FROM ztab CLIENT SPECIFIED (lv_cl) INTO TABLE @DATA(lt_r).`, rel: Release.v740sp02},
], "SELECT CLIENT SPECIFIED column list requires v740sp05");

const unionCorrespVersions = [
  `SELECT f1 FROM ztab UNION SELECT f1 FROM ztab INTO CORRESPONDING FIELDS OF @wa.`,
  `SELECT f1 FROM ztab UNION SELECT f1 FROM ('ztab') INTO CORRESPONDING FIELDS OF @wa.`,
  `SELECT f1 FROM ztab UNION SELECT f1 FROM ('ztab') CLIENT SPECIFIED WHERE k = @sy-mandt INTO CORRESPONDING FIELDS OF @wa.`,
  `SELECT f1 FROM ztab CLIENT SPECIFIED WHERE k = @sy-mandt UNION SELECT f1 FROM ('ztab') CLIENT SPECIFIED WHERE k = @sy-mandt INTO CORRESPONDING FIELDS OF @wa.`,
];

statementType(unionCorrespVersions, "SELECT UNION into corresponding fields", Statements.SelectLoop);

statementType([
  `SELECT * FROM ztab INTO wa UP TO 5 ROWS FOR ALL ENTRIES IN lt WHERE col = lt-col.`,
  `SELECT * FROM ztab INTO wa UP TO lv_n ROWS FOR ALL ENTRIES IN lt WHERE col = lt-col.`,
  `SELECT * FROM ztab INNER JOIN ztab2 ON ztab~k EQ ztab2~k INTO wa UP TO lv_n ROWS FOR ALL ENTRIES IN lt WHERE ztab~k EQ lt-k.`,
], "SELECT INTO structure UP TO ROWS FOR ALL ENTRIES", Statements.SelectLoop);

statementVersion([
  {abap: `SELECT col FROM ztab ORDER BY col INTO @DATA(lv_r) UP TO 1 ROWS OFFSET 5.`, rel: Release.v751},
  {abap: `SELECT col FROM ztab ORDER BY (lv_dyn) INTO @DATA(lv_r) UP TO 1 ROWS OFFSET 5.`, rel: Release.v751},
  {abap: `SELECT col FROM ztab ORDER BY col INTO TABLE @DATA(lt_r) PACKAGE SIZE 17 UP TO 1 ROWS OFFSET 2.`, rel: Release.v751},
], "SELECT OFFSET after INTO UP TO", Statements.SelectLoop);

statementVersion([
  {abap: `SELECT col FROM ztab ORDER BY col INTO TABLE @DATA(lt_r) OFFSET 5 UP TO 10 ROWS.`, rel: Release.v751},
  {abap: `SELECT col FROM ztab ORDER BY (lv_dyn) INTO CORRESPONDING FIELDS OF TABLE @lt_r OFFSET @lv_off UP TO @lv_max ROWS.`, rel: Release.v751},
  {abap: `SELECT FROM ztab FIELDS col ORDER BY col INTO TABLE @DATA(lt_r) OFFSET 5 UP TO 10 ROWS.`, rel: Release.v751},
], "SELECT OFFSET before UP TO after INTO TABLE", Statements.Select);

statementVersion([
  {abap: `SELECT col FROM ztab ORDER BY col INTO @DATA(lv_r) OFFSET 5 UP TO 1 ROWS.`, rel: Release.v751},
], "SELECT OFFSET before UP TO after INTO", Statements.SelectLoop);

statementExpectFail([
  `SELECT col FROM ztab ORDER BY col INTO TABLE @lt OFFSET 5 UP TO 10 ROWS OFFSET 5.`,
  `SELECT col FROM ztab ORDER BY col INTO TABLE @lt UP TO 10 ROWS OFFSET 5 UP TO 10 ROWS.`,
  `SELECT * FROM tadir INTO TABLE @lt_tadir ORDER BY obj_name OFFSET 5 UP TO 10 ROWS.`,
], "SELECT, OFFSET and UP TO at most once, not directly after ORDER BY");

statementType([
  `WITH +cte AS ( SELECT col FROM ztab ) SELECT FROM +cte FIELDS col INTO TABLE @DATA(lt_r).`,
], "WITH parses as With not Select", Statements.With);

statementType([
  `WITH +cte AS ( SELECT col FROM ztab ) SELECT FROM +cte FIELDS col INTO @wa.`,
], "WITH parses as WithLoop not Select", Statements.WithLoop);

statementExpectFail([
  `SELECT col FROM ztab INTO @wa PACKAGE SIZE 10.`,
  `SELECT col FROM ztab INTO lv_wa PACKAGE SIZE 10.`,
], "PACKAGE SIZE requires INTO TABLE");

statementExpectFail([
  `SELECT col FROM ztab INTO TABLE @lt INTO @wa.`,
  `SELECT col FROM ztab INTO @wa INTO TABLE @lt.`,
], "SELECT allows only one trailing INTO target");

statementExpectFail([
  `SELECT field FROM table INTO TABLE lt_table WHERE field IN ( SELECT SINGLE FOR UPDATE * FROM ztab WHERE field = lv_field ).`,
], "SELECT SINGLE FOR UPDATE in IN subquery");

// #2555, UP TO and OFFSET go before ORDER BY or after a trailing INTO, not directly after ORDER BY
statementExpectFail([
  `SELECT * FROM tadir INTO TABLE lt_tadir ORDER BY obj_name UP TO 100 ROWS.`,
  `SELECT * FROM tadir INTO TABLE lt_tadir ORDER BY PRIMARY KEY UP TO 100 ROWS.`,
  `SELECT * FROM tadir INTO TABLE lt_tadir ORDER BY obj_name UP TO lv_n ROWS.`,
  `SELECT * FROM tadir INTO TABLE lt_tadir ORDER BY obj_name DESCENDING UP TO 10 ROWS.`,
  `SELECT * FROM tadir INTO TABLE lt_tadir ORDER BY obj_name, pgmid UP TO 10 ROWS.`,
  `SELECT * FROM tadir INTO TABLE lt_tadir WHERE obj_name = 'X' ORDER BY obj_name UP TO 100 ROWS.`,
  `SELECT * FROM tadir INTO TABLE @lt_tadir ORDER BY obj_name UP TO 10 ROWS OFFSET 5.`,
  `SELECT * FROM tadir INTO TABLE @lt_tadir ORDER BY obj_name OFFSET 5.`,
  `SELECT * FROM tadir INTO ls_tadir ORDER BY obj_name UP TO 10 ROWS.`,
  `SELECT FROM tadir FIELDS * ORDER BY obj_name UP TO 10 ROWS INTO TABLE @lt_tadir.`,
], "SELECT, UP TO or OFFSET directly after ORDER BY");

statementType([
  `SELECT * FROM tadir INTO TABLE lt_tadir UP TO 100 ROWS ORDER BY obj_name.`,
  `SELECT * FROM tadir UP TO 100 ROWS INTO TABLE lt_tadir WHERE obj_name = 'X' ORDER BY PRIMARY KEY.`,
  `SELECT * FROM tadir ORDER BY obj_name INTO TABLE @lt_tadir UP TO 100 ROWS.`,
  `SELECT FROM tadir FIELDS * ORDER BY obj_name INTO TABLE @lt_tadir UP TO 10 ROWS OFFSET 2.`,
  `SELECT * FROM tadir INTO TABLE lt_tadir ORDER BY obj_name pgmid DESCENDING object.`,
  `SELECT * FROM tadir INTO TABLE @lt_tadir ORDER BY obj_name, pgmid DESCENDING.`,
], "SELECT, UP TO before ORDER BY or after a trailing INTO", Statements.Select);

// keywords that are valid column names in SELECT <kw> FROM ztab INTO @wa.
statementType([
  `SELECT ABAP FROM ztab INTO @wa.`,
  `SELECT ABBREVIATION FROM ztab INTO @wa.`,
  `SELECT ACCEPTING FROM ztab INTO @wa.`,
  `SELECT ACCESS FROM ztab INTO @wa.`,
  `SELECT ADOPT FROM ztab INTO @wa.`,
  `SELECT AHEAD FROM ztab INTO @wa.`,
  `SELECT ALL FROM ztab INTO @wa.`,
  `SELECT ALLOWED FROM ztab INTO @wa.`,
  `SELECT ALPHANUM FROM ztab INTO @wa.`,
  `SELECT AND FROM ztab INTO @wa.`,
  `SELECT ANY FROM ztab INTO @wa.`,
  `SELECT ANYWHERE FROM ztab INTO @wa.`,
  `SELECT ASCENDING FROM ztab INTO @wa.`,
  `SELECT ASSOCIATION FROM ztab INTO @wa.`,
  `SELECT ASSOCIATIONS FROM ztab INTO @wa.`,
  `SELECT AUTHORITY_CHECK FROM ztab INTO @wa.`,
  `SELECT AVG FROM ztab INTO @wa.`,
  `SELECT BALANCE FROM ztab INTO @wa.`,
  `SELECT BASE FROM ztab INTO @wa.`,
  `SELECT BEGINNING FROM ztab INTO @wa.`,
  `SELECT BETWEEN FROM ztab INTO @wa.`,
  `SELECT BITFIELD FROM ztab INTO @wa.`,
  `SELECT BLOB FROM ztab INTO @wa.`,
  `SELECT BREAKUP FROM ztab INTO @wa.`,
  `SELECT BUFFER FROM ztab INTO @wa.`,
  `SELECT BULK FROM ztab INTO @wa.`,
  `SELECT BY FROM ztab INTO @wa.`,
  `SELECT BYPASSING FROM ztab INTO @wa.`,
  `SELECT CACHE FROM ztab INTO @wa.`,
  `SELECT CALCULATION FROM ztab INTO @wa.`,
  `SELECT CAST FROM ztab INTO @wa.`,
  `SELECT CHAR FROM ztab INTO @wa.`,
  `SELECT CHECK FROM ztab INTO @wa.`,
  `SELECT CHILD FROM ztab INTO @wa.`,
  `SELECT CLIENT FROM ztab INTO @wa.`,
  `SELECT CLIENTS FROM ztab INTO @wa.`,
  `SELECT CLNT FROM ztab INTO @wa.`,
  `SELECT CLOB FROM ztab INTO @wa.`,
  `SELECT CLOSE FROM ztab INTO @wa.`,
  `SELECT COLUMNS FROM ztab INTO @wa.`,
  `SELECT COMPARE FROM ztab INTO @wa.`,
  `SELECT COMPARISON FROM ztab INTO @wa.`,
  `SELECT CONDITION FROM ztab INTO @wa.`,
  `SELECT CONNECTION FROM ztab INTO @wa.`,
  `SELECT CONVERT_LEGACY_COLUMNS FROM ztab INTO @wa.`,
  `SELECT CORR FROM ztab INTO @wa.`,
  `SELECT CORRESPONDING FROM ztab INTO @wa.`,
  `SELECT CORR_SPEARMAN FROM ztab INTO @wa.`,
  `SELECT COUNT FROM ztab INTO @wa.`,
  `SELECT CREATE FROM ztab INTO @wa.`,
  `SELECT CREATING FROM ztab INTO @wa.`,
  `SELECT CROSS FROM ztab INTO @wa.`,
  `SELECT CUKY FROM ztab INTO @wa.`,
  `SELECT CURR FROM ztab INTO @wa.`,
  `SELECT CURRENT FROM ztab INTO @wa.`,
  `SELECT CURSOR FROM ztab INTO @wa.`,
  `SELECT CYCLES FROM ztab INTO @wa.`,
  `SELECT D16D FROM ztab INTO @wa.`,
  `SELECT D16N FROM ztab INTO @wa.`,
  `SELECT D16R FROM ztab INTO @wa.`,
  `SELECT D34D FROM ztab INTO @wa.`,
  `SELECT D34N FROM ztab INTO @wa.`,
  `SELECT D34R FROM ztab INTO @wa.`,
  `SELECT DATE FROM ztab INTO @wa.`,
  `SELECT DATN FROM ztab INTO @wa.`,
  `SELECT DATS FROM ztab INTO @wa.`,
  `SELECT DEC FROM ztab INTO @wa.`,
  `SELECT DECAY FROM ztab INTO @wa.`,
  `SELECT DECFLOAT16 FROM ztab INTO @wa.`,
  `SELECT DECFLOAT34 FROM ztab INTO @wa.`,
  `SELECT DECLARE FROM ztab INTO @wa.`,
  `SELECT DEFAULT FROM ztab INTO @wa.`,
  `SELECT DELETE FROM ztab INTO @wa.`,
  `SELECT DENSE_RANK FROM ztab INTO @wa.`,
  `SELECT DEPTH FROM ztab INTO @wa.`,
  `SELECT DESCENDING FROM ztab INTO @wa.`,
  `SELECT DEVALUATE FROM ztab INTO @wa.`,
  `SELECT DF16_DEC FROM ztab INTO @wa.`,
  `SELECT DF16_RAW FROM ztab INTO @wa.`,
  `SELECT DF34_DEC FROM ztab INTO @wa.`,
  `SELECT DF34_RAW FROM ztab INTO @wa.`,
  `SELECT DISTANCE FROM ztab INTO @wa.`,
  `SELECT DUPLICATE FROM ztab INTO @wa.`,
  `SELECT ELSE FROM ztab INTO @wa.`,
  `SELECT END FROM ztab INTO @wa.`,
  `SELECT ENTITY FROM ztab INTO @wa.`,
  `SELECT ENTRIES FROM ztab INTO @wa.`,
  `SELECT EQ FROM ztab INTO @wa.`,
  `SELECT ERROR FROM ztab INTO @wa.`,
  `SELECT ESCAPE FROM ztab INTO @wa.`,
  `SELECT EXACT FROM ztab INTO @wa.`,
  `SELECT EXCESS FROM ztab INTO @wa.`,
  `SELECT EXPOSE FROM ztab INTO @wa.`,
  `SELECT EXPOSING FROM ztab INTO @wa.`,
  `SELECT EXTENDED FROM ztab INTO @wa.`,
  `SELECT FACTOR FROM ztab INTO @wa.`,
  `SELECT FETCH FROM ztab INTO @wa.`,
  `SELECT FIELDS FROM ztab INTO @wa.`,
  `SELECT FIRST FROM ztab INTO @wa.`,
  `SELECT FIRST_VALUE FROM ztab INTO @wa.`,
  `SELECT FLEXIBLE FROM ztab INTO @wa.`,
  `SELECT FLTP FROM ztab INTO @wa.`,
  `SELECT FOLLOWING FROM ztab INTO @wa.`,
  `SELECT FORCE FROM ztab INTO @wa.`,
  `SELECT FUZZY FROM ztab INTO @wa.`,
  `SELECT GAUSSIAN FROM ztab INTO @wa.`,
  `SELECT GE FROM ztab INTO @wa.`,
  `SELECT GENERATE FROM ztab INTO @wa.`,
  `SELECT GROUP FROM ztab INTO @wa.`,
  `SELECT GROUPING FROM ztab INTO @wa.`,
  `SELECT GT FROM ztab INTO @wa.`,
  `SELECT HIERARCHY FROM ztab INTO @wa.`,
  `SELECT HIERARCHY_ANCESTORS FROM ztab INTO @wa.`,
  `SELECT HIERARCHY_ANCESTORS_AGGREGATE FROM ztab INTO @wa.`,
  `SELECT HIERARCHY_DESCENDANTS FROM ztab INTO @wa.`,
  `SELECT HIERARCHY_DESCENDANTS_AGGREGATE FROM ztab INTO @wa.`,
  `SELECT HIERARCHY_SIBLINGS FROM ztab INTO @wa.`,
  `SELECT HOLD FROM ztab INTO @wa.`,
  `SELECT HOUSE FROM ztab INTO @wa.`,
  `SELECT IDENTIFIER FROM ztab INTO @wa.`,
  `SELECT IGNORE FROM ztab INTO @wa.`,
  `SELECT IN FROM ztab INTO @wa.`,
  `SELECT INCLUDING FROM ztab INTO @wa.`,
  `SELECT INCREMENTAL FROM ztab INTO @wa.`,
  `SELECT INDICATORS FROM ztab INTO @wa.`,
  `SELECT INITIAL FROM ztab INTO @wa.`,
  `SELECT INNER FROM ztab INTO @wa.`,
  `SELECT INPUT FROM ztab INTO @wa.`,
  `SELECT INT1 FROM ztab INTO @wa.`,
  `SELECT INT2 FROM ztab INTO @wa.`,
  `SELECT INT4 FROM ztab INTO @wa.`,
  `SELECT INT8 FROM ztab INTO @wa.`,
  `SELECT IS FROM ztab INTO @wa.`,
  `SELECT IS_MASKED FROM ztab INTO @wa.`,
  `SELECT JOIN FROM ztab INTO @wa.`,
  `SELECT KEY FROM ztab INTO @wa.`,
  `SELECT KEYS FROM ztab INTO @wa.`,
  `SELECT LAG FROM ztab INTO @wa.`,
  `SELECT LANG FROM ztab INTO @wa.`,
  `SELECT LANGUAGE FROM ztab INTO @wa.`,
  `SELECT LAST FROM ztab INTO @wa.`,
  `SELECT LAST_VALUE FROM ztab INTO @wa.`,
  `SELECT LE FROM ztab INTO @wa.`,
  `SELECT LEAD FROM ztab INTO @wa.`,
  `SELECT LEAVES FROM ztab INTO @wa.`,
  `SELECT LEFT FROM ztab INTO @wa.`,
  `SELECT LENGTH FROM ztab INTO @wa.`,
  `SELECT LEVEL FROM ztab INTO @wa.`,
  `SELECT LEVELED FROM ztab INTO @wa.`,
  `SELECT LEVELS FROM ztab INTO @wa.`,
  `SELECT LIKE FROM ztab INTO @wa.`,
  `SELECT LINEAR FROM ztab INTO @wa.`,
  `SELECT LOAD FROM ztab INTO @wa.`,
  `SELECT LOCATOR FROM ztab INTO @wa.`,
  `SELECT LOGARITHMIC FROM ztab INTO @wa.`,
  `SELECT LT FROM ztab INTO @wa.`,
  `SELECT MANY FROM ztab INTO @wa.`,
  `SELECT MAPPING FROM ztab INTO @wa.`,
  `SELECT MATCH FROM ztab INTO @wa.`,
  `SELECT MATCHED FROM ztab INTO @wa.`,
  `SELECT MATCHING FROM ztab INTO @wa.`,
  `SELECT MAX FROM ztab INTO @wa.`,
  `SELECT MEASURES FROM ztab INTO @wa.`,
  `SELECT MEDIAN FROM ztab INTO @wa.`,
  `SELECT MERGE FROM ztab INTO @wa.`,
  `SELECT MIN FROM ztab INTO @wa.`,
  `SELECT MINIMAL FROM ztab INTO @wa.`,
  `SELECT MODE FROM ztab INTO @wa.`,
  `SELECT MULTIPLE FROM ztab INTO @wa.`,
  `SELECT NE FROM ztab INTO @wa.`,
  `SELECT NEW FROM ztab INTO @wa.`,
  `SELECT NEXT FROM ztab INTO @wa.`,
  `SELECT NON FROM ztab INTO @wa.`,
  `SELECT NOWAIT FROM ztab INTO @wa.`,
  `SELECT NTILE FROM ztab INTO @wa.`,
  `SELECT NULL FROM ztab INTO @wa.`,
  `SELECT NULLS FROM ztab INTO @wa.`,
  `SELECT NUMBER FROM ztab INTO @wa.`,
  `SELECT NUMC FROM ztab INTO @wa.`,
  `SELECT OF FROM ztab INTO @wa.`,
  `SELECT OFF FROM ztab INTO @wa.`,
  `SELECT OFFSET FROM ztab INTO @wa.`,
  `SELECT ON FROM ztab INTO @wa.`,
  `SELECT ONE FROM ztab INTO @wa.`,
  `SELECT ONLY FROM ztab INTO @wa.`,
  `SELECT OPEN FROM ztab INTO @wa.`,
  `SELECT OPTIONS FROM ztab INTO @wa.`,
  `SELECT OR FROM ztab INTO @wa.`,
  `SELECT ORDER FROM ztab INTO @wa.`,
  `SELECT ORPHANS FROM ztab INTO @wa.`,
  `SELECT OTHER FROM ztab INTO @wa.`,
  `SELECT OUTER FROM ztab INTO @wa.`,
  `SELECT OVER FROM ztab INTO @wa.`,
  `SELECT PACKAGE FROM ztab INTO @wa.`,
  `SELECT PARENT FROM ztab INTO @wa.`,
  `SELECT PARENTS FROM ztab INTO @wa.`,
  `SELECT PARTITION FROM ztab INTO @wa.`,
  `SELECT PERIOD FROM ztab INTO @wa.`,
  `SELECT POSTCODE FROM ztab INTO @wa.`,
  `SELECT PRECEDING FROM ztab INTO @wa.`,
  `SELECT PRIMARY FROM ztab INTO @wa.`,
  `SELECT PRIVILEGED FROM ztab INTO @wa.`,
  `SELECT PRODUCT FROM ztab INTO @wa.`,
  `SELECT PROVIDED FROM ztab INTO @wa.`,
  `SELECT QUAN FROM ztab INTO @wa.`,
  `SELECT RANK FROM ztab INTO @wa.`,
  `SELECT RAW FROM ztab INTO @wa.`,
  `SELECT RAWSTRING FROM ztab INTO @wa.`,
  `SELECT READER FROM ztab INTO @wa.`,
  `SELECT RECURSE FROM ztab INTO @wa.`,
  `SELECT REDIRECTED FROM ztab INTO @wa.`,
  `SELECT RESULT FROM ztab INTO @wa.`,
  `SELECT RETAIN FROM ztab INTO @wa.`,
  `SELECT RIGHT FROM ztab INTO @wa.`,
  `SELECT ROOT FROM ztab INTO @wa.`,
  `SELECT ROW FROM ztab INTO @wa.`,
  `SELECT ROW_NUMBER FROM ztab INTO @wa.`,
  `SELECT ROWS FROM ztab INTO @wa.`,
  `SELECT SCALE FROM ztab INTO @wa.`,
  `SELECT SCORE FROM ztab INTO @wa.`,
  `SELECT SEARCH FROM ztab INTO @wa.`,
  `SELECT SELECT FROM ztab INTO @wa.`,
  `SELECT SET FROM ztab INTO @wa.`,
  `SELECT SETS FROM ztab INTO @wa.`,
  `SELECT SIBLINGS FROM ztab INTO @wa.`,
  `SELECT SIMILARITY FROM ztab INTO @wa.`,
  `SELECT SIZE FROM ztab INTO @wa.`,
  `SELECT SOME FROM ztab INTO @wa.`,
  `SELECT SOURCE FROM ztab INTO @wa.`,
  `SELECT SPANTREE FROM ztab INTO @wa.`,
  `SELECT SPECIFIED FROM ztab INTO @wa.`,
  `SELECT SPELL FROM ztab INTO @wa.`,
  `SELECT SSTRING FROM ztab INTO @wa.`,
  `SELECT START FROM ztab INTO @wa.`,
  `SELECT STDDEV FROM ztab INTO @wa.`,
  `SELECT STRING FROM ztab INTO @wa.`,
  `SELECT STRING_AGG FROM ztab INTO @wa.`,
  `SELECT STRUCTURE FROM ztab INTO @wa.`,
  `SELECT SUBSTRING FROM ztab INTO @wa.`,
  `SELECT SUBTOTAL FROM ztab INTO @wa.`,
  `SELECT SUM FROM ztab INTO @wa.`,
  `SELECT SYMMETRIC FROM ztab INTO @wa.`,
  `SELECT TABLE FROM ztab INTO @wa.`,
  `SELECT TEMPORAL FROM ztab INTO @wa.`,
  `SELECT TEXT FROM ztab INTO @wa.`,
  `SELECT THEN FROM ztab INTO @wa.`,
  `SELECT THRESHOLD FROM ztab INTO @wa.`,
  `SELECT TIMN FROM ztab INTO @wa.`,
  `SELECT TIMS FROM ztab INTO @wa.`,
  `SELECT TO FROM ztab INTO @wa.`,
  `SELECT TOKEN FROM ztab INTO @wa.`,
  `SELECT TOLERANCE FROM ztab INTO @wa.`,
  `SELECT TOTAL FROM ztab INTO @wa.`,
  `SELECT TRANSLATION FROM ztab INTO @wa.`,
  `SELECT TYPE FROM ztab INTO @wa.`,
  `SELECT UNBOUNDED FROM ztab INTO @wa.`,
  `SELECT UNIT FROM ztab INTO @wa.`,
  `SELECT UNTIL FROM ztab INTO @wa.`,
  `SELECT UP FROM ztab INTO @wa.`,
  `SELECT UPDATE FROM ztab INTO @wa.`,
  `SELECT USING FROM ztab INTO @wa.`,
  `SELECT UTCLONG FROM ztab INTO @wa.`,
  `SELECT VALID FROM ztab INTO @wa.`,
  `SELECT VALUES FROM ztab INTO @wa.`,
  `SELECT VAR FROM ztab INTO @wa.`,
  `SELECT VIA FROM ztab INTO @wa.`,
  `SELECT VIEW FROM ztab INTO @wa.`,
  `SELECT WEIGHT FROM ztab INTO @wa.`,
  `SELECT WITH FROM ztab INTO @wa.`,
  `SELECT WORD FROM ztab INTO @wa.`,
], "SELECT: keywords valid as column names", Statements.SelectLoop);

// keywords reserved in SELECT field list
statementExpectFail([
  `SELECT APPENDING FROM ztab INTO @wa.`,
  `SELECT AS FROM ztab INTO @wa.`,
  `SELECT CASE FROM ztab INTO @wa.`,
  `SELECT EXCEPT FROM ztab INTO @wa.`,
  `SELECT EXISTS FROM ztab INTO @wa.`,
  `SELECT FOR FROM ztab INTO @wa.`,
  `SELECT FROM FROM ztab INTO @wa.`,
  `SELECT HAVING FROM ztab INTO @wa.`,
  `SELECT INSERT FROM ztab INTO @wa.`,
  `SELECT INTERSECT FROM ztab INTO @wa.`,
  `SELECT INTO FROM ztab INTO @wa.`,
  `SELECT MODIFY FROM ztab INTO @wa.`,
  `SELECT NOT FROM ztab INTO @wa.`,
  `SELECT UNION FROM ztab INTO @wa.`,
  `SELECT WHEN FROM ztab INTO @wa.`,
  `SELECT WHERE FROM ztab INTO @wa.`,
], "SELECT: keywords reserved (cannot be column names)");

// keywords that are valid column names in SELECT SINGLE <kw> FROM ztab INTO @wa.
statementType([
  `SELECT SINGLE ABAP FROM ztab INTO @wa.`,
  `SELECT SINGLE ABBREVIATION FROM ztab INTO @wa.`,
  `SELECT SINGLE ACCEPTING FROM ztab INTO @wa.`,
  `SELECT SINGLE ACCESS FROM ztab INTO @wa.`,
  `SELECT SINGLE ADOPT FROM ztab INTO @wa.`,
  `SELECT SINGLE AHEAD FROM ztab INTO @wa.`,
  `SELECT SINGLE ALL FROM ztab INTO @wa.`,
  `SELECT SINGLE ALLOWED FROM ztab INTO @wa.`,
  `SELECT SINGLE ALPHANUM FROM ztab INTO @wa.`,
  `SELECT SINGLE AND FROM ztab INTO @wa.`,
  `SELECT SINGLE ANY FROM ztab INTO @wa.`,
  `SELECT SINGLE ANYWHERE FROM ztab INTO @wa.`,
  `SELECT SINGLE ASCENDING FROM ztab INTO @wa.`,
  `SELECT SINGLE ASSOCIATION FROM ztab INTO @wa.`,
  `SELECT SINGLE ASSOCIATIONS FROM ztab INTO @wa.`,
  `SELECT SINGLE AUTHORITY_CHECK FROM ztab INTO @wa.`,
  `SELECT SINGLE AVG FROM ztab INTO @wa.`,
  `SELECT SINGLE BALANCE FROM ztab INTO @wa.`,
  `SELECT SINGLE BASE FROM ztab INTO @wa.`,
  `SELECT SINGLE BEGINNING FROM ztab INTO @wa.`,
  `SELECT SINGLE BETWEEN FROM ztab INTO @wa.`,
  `SELECT SINGLE BITFIELD FROM ztab INTO @wa.`,
  `SELECT SINGLE BLOB FROM ztab INTO @wa.`,
  `SELECT SINGLE BREAKUP FROM ztab INTO @wa.`,
  `SELECT SINGLE BUFFER FROM ztab INTO @wa.`,
  `SELECT SINGLE BULK FROM ztab INTO @wa.`,
  `SELECT SINGLE BY FROM ztab INTO @wa.`,
  `SELECT SINGLE BYPASSING FROM ztab INTO @wa.`,
  `SELECT SINGLE CACHE FROM ztab INTO @wa.`,
  `SELECT SINGLE CALCULATION FROM ztab INTO @wa.`,
  `SELECT SINGLE CAST FROM ztab INTO @wa.`,
  `SELECT SINGLE CHAR FROM ztab INTO @wa.`,
  `SELECT SINGLE CHECK FROM ztab INTO @wa.`,
  `SELECT SINGLE CHILD FROM ztab INTO @wa.`,
  `SELECT SINGLE CLIENT FROM ztab INTO @wa.`,
  `SELECT SINGLE CLIENTS FROM ztab INTO @wa.`,
  `SELECT SINGLE CLNT FROM ztab INTO @wa.`,
  `SELECT SINGLE CLOB FROM ztab INTO @wa.`,
  `SELECT SINGLE CLOSE FROM ztab INTO @wa.`,
  `SELECT SINGLE COLUMNS FROM ztab INTO @wa.`,
  `SELECT SINGLE COMPARE FROM ztab INTO @wa.`,
  `SELECT SINGLE COMPARISON FROM ztab INTO @wa.`,
  `SELECT SINGLE CONDITION FROM ztab INTO @wa.`,
  `SELECT SINGLE CONNECTION FROM ztab INTO @wa.`,
  `SELECT SINGLE CONVERT_LEGACY_COLUMNS FROM ztab INTO @wa.`,
  `SELECT SINGLE CORR FROM ztab INTO @wa.`,
  `SELECT SINGLE CORRESPONDING FROM ztab INTO @wa.`,
  `SELECT SINGLE CORR_SPEARMAN FROM ztab INTO @wa.`,
  `SELECT SINGLE COUNT FROM ztab INTO @wa.`,
  `SELECT SINGLE CREATE FROM ztab INTO @wa.`,
  `SELECT SINGLE CREATING FROM ztab INTO @wa.`,
  `SELECT SINGLE CROSS FROM ztab INTO @wa.`,
  `SELECT SINGLE CUKY FROM ztab INTO @wa.`,
  `SELECT SINGLE CURR FROM ztab INTO @wa.`,
  `SELECT SINGLE CURRENT FROM ztab INTO @wa.`,
  `SELECT SINGLE CURSOR FROM ztab INTO @wa.`,
  `SELECT SINGLE CYCLES FROM ztab INTO @wa.`,
  `SELECT SINGLE D16D FROM ztab INTO @wa.`,
  `SELECT SINGLE D16N FROM ztab INTO @wa.`,
  `SELECT SINGLE D16R FROM ztab INTO @wa.`,
  `SELECT SINGLE D34D FROM ztab INTO @wa.`,
  `SELECT SINGLE D34N FROM ztab INTO @wa.`,
  `SELECT SINGLE D34R FROM ztab INTO @wa.`,
  `SELECT SINGLE DATE FROM ztab INTO @wa.`,
  `SELECT SINGLE DATN FROM ztab INTO @wa.`,
  `SELECT SINGLE DATS FROM ztab INTO @wa.`,
  `SELECT SINGLE DEC FROM ztab INTO @wa.`,
  `SELECT SINGLE DECAY FROM ztab INTO @wa.`,
  `SELECT SINGLE DECFLOAT16 FROM ztab INTO @wa.`,
  `SELECT SINGLE DECFLOAT34 FROM ztab INTO @wa.`,
  `SELECT SINGLE DECLARE FROM ztab INTO @wa.`,
  `SELECT SINGLE DEFAULT FROM ztab INTO @wa.`,
  `SELECT SINGLE DELETE FROM ztab INTO @wa.`,
  `SELECT SINGLE DENSE_RANK FROM ztab INTO @wa.`,
  `SELECT SINGLE DEPTH FROM ztab INTO @wa.`,
  `SELECT SINGLE DESCENDING FROM ztab INTO @wa.`,
  `SELECT SINGLE DEVALUATE FROM ztab INTO @wa.`,
  `SELECT SINGLE DF16_DEC FROM ztab INTO @wa.`,
  `SELECT SINGLE DF16_RAW FROM ztab INTO @wa.`,
  `SELECT SINGLE DF34_DEC FROM ztab INTO @wa.`,
  `SELECT SINGLE DF34_RAW FROM ztab INTO @wa.`,
  `SELECT SINGLE DISTANCE FROM ztab INTO @wa.`,
  `SELECT SINGLE DUPLICATE FROM ztab INTO @wa.`,
  `SELECT SINGLE ELSE FROM ztab INTO @wa.`,
  `SELECT SINGLE END FROM ztab INTO @wa.`,
  `SELECT SINGLE ENTITY FROM ztab INTO @wa.`,
  `SELECT SINGLE ENTRIES FROM ztab INTO @wa.`,
  `SELECT SINGLE EQ FROM ztab INTO @wa.`,
  `SELECT SINGLE ERROR FROM ztab INTO @wa.`,
  `SELECT SINGLE ESCAPE FROM ztab INTO @wa.`,
  `SELECT SINGLE EXACT FROM ztab INTO @wa.`,
  `SELECT SINGLE EXCESS FROM ztab INTO @wa.`,
  `SELECT SINGLE EXPOSE FROM ztab INTO @wa.`,
  `SELECT SINGLE EXPOSING FROM ztab INTO @wa.`,
  `SELECT SINGLE EXTENDED FROM ztab INTO @wa.`,
  `SELECT SINGLE FACTOR FROM ztab INTO @wa.`,
  `SELECT SINGLE FETCH FROM ztab INTO @wa.`,
  `SELECT SINGLE FIELDS FROM ztab INTO @wa.`,
  `SELECT SINGLE FIRST FROM ztab INTO @wa.`,
  `SELECT SINGLE FIRST_VALUE FROM ztab INTO @wa.`,
  `SELECT SINGLE FLEXIBLE FROM ztab INTO @wa.`,
  `SELECT SINGLE FLTP FROM ztab INTO @wa.`,
  `SELECT SINGLE FOLLOWING FROM ztab INTO @wa.`,
  `SELECT SINGLE FORCE FROM ztab INTO @wa.`,
  `SELECT SINGLE FUZZY FROM ztab INTO @wa.`,
  `SELECT SINGLE GAUSSIAN FROM ztab INTO @wa.`,
  `SELECT SINGLE GE FROM ztab INTO @wa.`,
  `SELECT SINGLE GENERATE FROM ztab INTO @wa.`,
  `SELECT SINGLE GROUP FROM ztab INTO @wa.`,
  `SELECT SINGLE GROUPING FROM ztab INTO @wa.`,
  `SELECT SINGLE GT FROM ztab INTO @wa.`,
  `SELECT SINGLE HIERARCHY FROM ztab INTO @wa.`,
  `SELECT SINGLE HIERARCHY_ANCESTORS FROM ztab INTO @wa.`,
  `SELECT SINGLE HIERARCHY_ANCESTORS_AGGREGATE FROM ztab INTO @wa.`,
  `SELECT SINGLE HIERARCHY_DESCENDANTS FROM ztab INTO @wa.`,
  `SELECT SINGLE HIERARCHY_DESCENDANTS_AGGREGATE FROM ztab INTO @wa.`,
  `SELECT SINGLE HIERARCHY_SIBLINGS FROM ztab INTO @wa.`,
  `SELECT SINGLE HOLD FROM ztab INTO @wa.`,
  `SELECT SINGLE HOUSE FROM ztab INTO @wa.`,
  `SELECT SINGLE IDENTIFIER FROM ztab INTO @wa.`,
  `SELECT SINGLE IGNORE FROM ztab INTO @wa.`,
  `SELECT SINGLE IN FROM ztab INTO @wa.`,
  `SELECT SINGLE INCLUDING FROM ztab INTO @wa.`,
  `SELECT SINGLE INCREMENTAL FROM ztab INTO @wa.`,
  `SELECT SINGLE INDICATORS FROM ztab INTO @wa.`,
  `SELECT SINGLE INITIAL FROM ztab INTO @wa.`,
  `SELECT SINGLE INNER FROM ztab INTO @wa.`,
  `SELECT SINGLE INPUT FROM ztab INTO @wa.`,
  `SELECT SINGLE INT1 FROM ztab INTO @wa.`,
  `SELECT SINGLE INT2 FROM ztab INTO @wa.`,
  `SELECT SINGLE INT4 FROM ztab INTO @wa.`,
  `SELECT SINGLE INT8 FROM ztab INTO @wa.`,
  `SELECT SINGLE IS FROM ztab INTO @wa.`,
  `SELECT SINGLE IS_MASKED FROM ztab INTO @wa.`,
  `SELECT SINGLE JOIN FROM ztab INTO @wa.`,
  `SELECT SINGLE KEY FROM ztab INTO @wa.`,
  `SELECT SINGLE KEYS FROM ztab INTO @wa.`,
  `SELECT SINGLE LAG FROM ztab INTO @wa.`,
  `SELECT SINGLE LANG FROM ztab INTO @wa.`,
  `SELECT SINGLE LANGUAGE FROM ztab INTO @wa.`,
  `SELECT SINGLE LAST FROM ztab INTO @wa.`,
  `SELECT SINGLE LAST_VALUE FROM ztab INTO @wa.`,
  `SELECT SINGLE LE FROM ztab INTO @wa.`,
  `SELECT SINGLE LEAD FROM ztab INTO @wa.`,
  `SELECT SINGLE LEAVES FROM ztab INTO @wa.`,
  `SELECT SINGLE LEFT FROM ztab INTO @wa.`,
  `SELECT SINGLE LENGTH FROM ztab INTO @wa.`,
  `SELECT SINGLE LEVEL FROM ztab INTO @wa.`,
  `SELECT SINGLE LEVELED FROM ztab INTO @wa.`,
  `SELECT SINGLE LEVELS FROM ztab INTO @wa.`,
  `SELECT SINGLE LIKE FROM ztab INTO @wa.`,
  `SELECT SINGLE LINEAR FROM ztab INTO @wa.`,
  `SELECT SINGLE LOAD FROM ztab INTO @wa.`,
  `SELECT SINGLE LOCATOR FROM ztab INTO @wa.`,
  `SELECT SINGLE LOGARITHMIC FROM ztab INTO @wa.`,
  `SELECT SINGLE LT FROM ztab INTO @wa.`,
  `SELECT SINGLE MANY FROM ztab INTO @wa.`,
  `SELECT SINGLE MAPPING FROM ztab INTO @wa.`,
  `SELECT SINGLE MATCH FROM ztab INTO @wa.`,
  `SELECT SINGLE MATCHED FROM ztab INTO @wa.`,
  `SELECT SINGLE MATCHING FROM ztab INTO @wa.`,
  `SELECT SINGLE MAX FROM ztab INTO @wa.`,
  `SELECT SINGLE MEASURES FROM ztab INTO @wa.`,
  `SELECT SINGLE MEDIAN FROM ztab INTO @wa.`,
  `SELECT SINGLE MERGE FROM ztab INTO @wa.`,
  `SELECT SINGLE MIN FROM ztab INTO @wa.`,
  `SELECT SINGLE MINIMAL FROM ztab INTO @wa.`,
  `SELECT SINGLE MODE FROM ztab INTO @wa.`,
  `SELECT SINGLE MULTIPLE FROM ztab INTO @wa.`,
  `SELECT SINGLE NE FROM ztab INTO @wa.`,
  `SELECT SINGLE NEW FROM ztab INTO @wa.`,
  `SELECT SINGLE NEXT FROM ztab INTO @wa.`,
  `SELECT SINGLE NON FROM ztab INTO @wa.`,
  `SELECT SINGLE NOWAIT FROM ztab INTO @wa.`,
  `SELECT SINGLE NTILE FROM ztab INTO @wa.`,
  `SELECT SINGLE NULL FROM ztab INTO @wa.`,
  `SELECT SINGLE NULLS FROM ztab INTO @wa.`,
  `SELECT SINGLE NUMBER FROM ztab INTO @wa.`,
  `SELECT SINGLE NUMC FROM ztab INTO @wa.`,
  `SELECT SINGLE OF FROM ztab INTO @wa.`,
  `SELECT SINGLE OFF FROM ztab INTO @wa.`,
  `SELECT SINGLE OFFSET FROM ztab INTO @wa.`,
  `SELECT SINGLE ON FROM ztab INTO @wa.`,
  `SELECT SINGLE ONE FROM ztab INTO @wa.`,
  `SELECT SINGLE ONLY FROM ztab INTO @wa.`,
  `SELECT SINGLE OPEN FROM ztab INTO @wa.`,
  `SELECT SINGLE OPTIONS FROM ztab INTO @wa.`,
  `SELECT SINGLE OR FROM ztab INTO @wa.`,
  `SELECT SINGLE ORDER FROM ztab INTO @wa.`,
  `SELECT SINGLE ORPHANS FROM ztab INTO @wa.`,
  `SELECT SINGLE OTHER FROM ztab INTO @wa.`,
  `SELECT SINGLE OUTER FROM ztab INTO @wa.`,
  `SELECT SINGLE OVER FROM ztab INTO @wa.`,
  `SELECT SINGLE PACKAGE FROM ztab INTO @wa.`,
  `SELECT SINGLE PARENT FROM ztab INTO @wa.`,
  `SELECT SINGLE PARENTS FROM ztab INTO @wa.`,
  `SELECT SINGLE PARTITION FROM ztab INTO @wa.`,
  `SELECT SINGLE PERIOD FROM ztab INTO @wa.`,
  `SELECT SINGLE POSTCODE FROM ztab INTO @wa.`,
  `SELECT SINGLE PRECEDING FROM ztab INTO @wa.`,
  `SELECT SINGLE PRIMARY FROM ztab INTO @wa.`,
  `SELECT SINGLE PRIVILEGED FROM ztab INTO @wa.`,
  `SELECT SINGLE PRODUCT FROM ztab INTO @wa.`,
  `SELECT SINGLE PROVIDED FROM ztab INTO @wa.`,
  `SELECT SINGLE QUAN FROM ztab INTO @wa.`,
  `SELECT SINGLE RANK FROM ztab INTO @wa.`,
  `SELECT SINGLE RAW FROM ztab INTO @wa.`,
  `SELECT SINGLE RAWSTRING FROM ztab INTO @wa.`,
  `SELECT SINGLE READER FROM ztab INTO @wa.`,
  `SELECT SINGLE RECURSE FROM ztab INTO @wa.`,
  `SELECT SINGLE REDIRECTED FROM ztab INTO @wa.`,
  `SELECT SINGLE RESULT FROM ztab INTO @wa.`,
  `SELECT SINGLE RETAIN FROM ztab INTO @wa.`,
  `SELECT SINGLE RIGHT FROM ztab INTO @wa.`,
  `SELECT SINGLE ROOT FROM ztab INTO @wa.`,
  `SELECT SINGLE ROW FROM ztab INTO @wa.`,
  `SELECT SINGLE ROW_NUMBER FROM ztab INTO @wa.`,
  `SELECT SINGLE ROWS FROM ztab INTO @wa.`,
  `SELECT SINGLE SCALE FROM ztab INTO @wa.`,
  `SELECT SINGLE SCORE FROM ztab INTO @wa.`,
  `SELECT SINGLE SEARCH FROM ztab INTO @wa.`,
  `SELECT SINGLE SELECT FROM ztab INTO @wa.`,
  `SELECT SINGLE SET FROM ztab INTO @wa.`,
  `SELECT SINGLE SETS FROM ztab INTO @wa.`,
  `SELECT SINGLE SIBLINGS FROM ztab INTO @wa.`,
  `SELECT SINGLE SIMILARITY FROM ztab INTO @wa.`,
  `SELECT SINGLE SOME FROM ztab INTO @wa.`,
  `SELECT SINGLE SOURCE FROM ztab INTO @wa.`,
  `SELECT SINGLE SPANTREE FROM ztab INTO @wa.`,
  `SELECT SINGLE SPECIFIED FROM ztab INTO @wa.`,
  `SELECT SINGLE SPELL FROM ztab INTO @wa.`,
  `SELECT SINGLE SSTRING FROM ztab INTO @wa.`,
  `SELECT SINGLE START FROM ztab INTO @wa.`,
  `SELECT SINGLE STDDEV FROM ztab INTO @wa.`,
  `SELECT SINGLE STRING FROM ztab INTO @wa.`,
  `SELECT SINGLE STRING_AGG FROM ztab INTO @wa.`,
  `SELECT SINGLE STRUCTURE FROM ztab INTO @wa.`,
  `SELECT SINGLE SUBSTRING FROM ztab INTO @wa.`,
  `SELECT SINGLE SUBTOTAL FROM ztab INTO @wa.`,
  `SELECT SINGLE SUM FROM ztab INTO @wa.`,
  `SELECT SINGLE SYMMETRIC FROM ztab INTO @wa.`,
  `SELECT SINGLE TABLE FROM ztab INTO @wa.`,
  `SELECT SINGLE TEMPORAL FROM ztab INTO @wa.`,
  `SELECT SINGLE TEXT FROM ztab INTO @wa.`,
  `SELECT SINGLE THEN FROM ztab INTO @wa.`,
  `SELECT SINGLE THRESHOLD FROM ztab INTO @wa.`,
  `SELECT SINGLE TIMN FROM ztab INTO @wa.`,
  `SELECT SINGLE TIMS FROM ztab INTO @wa.`,
  `SELECT SINGLE TO FROM ztab INTO @wa.`,
  `SELECT SINGLE TOKEN FROM ztab INTO @wa.`,
  `SELECT SINGLE TOLERANCE FROM ztab INTO @wa.`,
  `SELECT SINGLE TOTAL FROM ztab INTO @wa.`,
  `SELECT SINGLE TRANSLATION FROM ztab INTO @wa.`,
  `SELECT SINGLE TYPE FROM ztab INTO @wa.`,
  `SELECT SINGLE UNBOUNDED FROM ztab INTO @wa.`,
  `SELECT SINGLE UNIT FROM ztab INTO @wa.`,
  `SELECT SINGLE UNTIL FROM ztab INTO @wa.`,
  `SELECT SINGLE UP FROM ztab INTO @wa.`,
  `SELECT SINGLE UPDATE FROM ztab INTO @wa.`,
  `SELECT SINGLE USING FROM ztab INTO @wa.`,
  `SELECT SINGLE UTCLONG FROM ztab INTO @wa.`,
  `SELECT SINGLE VALID FROM ztab INTO @wa.`,
  `SELECT SINGLE VALUES FROM ztab INTO @wa.`,
  `SELECT SINGLE VAR FROM ztab INTO @wa.`,
  `SELECT SINGLE VIA FROM ztab INTO @wa.`,
  `SELECT SINGLE VIEW FROM ztab INTO @wa.`,
  `SELECT SINGLE WEIGHT FROM ztab INTO @wa.`,
  `SELECT SINGLE WITH FROM ztab INTO @wa.`,
  `SELECT SINGLE WORD FROM ztab INTO @wa.`,
], "SELECT SINGLE: keywords valid as column names", Statements.Select);

// keywords reserved in SELECT SINGLE field list
statementExpectFail([
  `SELECT SINGLE APPENDING FROM ztab INTO @wa.`,
  `SELECT SINGLE CASE FROM ztab INTO @wa.`,
  `SELECT SINGLE EXCEPT FROM ztab INTO @wa.`,
  `SELECT SINGLE EXISTS FROM ztab INTO @wa.`,
  `SELECT SINGLE FOR FROM ztab INTO @wa.`,
  `SELECT SINGLE FROM FROM ztab INTO @wa.`,
  `SELECT SINGLE HAVING FROM ztab INTO @wa.`,
  `SELECT SINGLE INSERT FROM ztab INTO @wa.`,
  `SELECT SINGLE INTERSECT FROM ztab INTO @wa.`,
  `SELECT SINGLE INTO FROM ztab INTO @wa.`,
  `SELECT SINGLE MODIFY FROM ztab INTO @wa.`,
  `SELECT SINGLE NOT FROM ztab INTO @wa.`,
  `SELECT SINGLE UNION FROM ztab INTO @wa.`,
  `SELECT SINGLE WHEN FROM ztab INTO @wa.`,
  `SELECT SINGLE WHERE FROM ztab INTO @wa.`,
], "SELECT SINGLE: keywords reserved (cannot be column names)");

statementVersionOk([
  // HIERARCHY generator: CHILD TO PARENT ASSOCIATION + START WHERE (minimal)
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with SIBLINGS ORDER BY
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root SIBLINGS ORDER BY sort_key ASCENDING ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with DEPTH
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root DEPTH 3 ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with MULTIPLE PARENTS NOT ALLOWED
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root MULTIPLE PARENTS NOT ALLOWED ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with MULTIPLE PARENTS ALLOWED
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root MULTIPLE PARENTS ALLOWED ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with MULTIPLE PARENTS LEAVES ONLY
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root MULTIPLE PARENTS LEAVES ONLY ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with ORPHAN IGNORE
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root ORPHAN IGNORE ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with ORPHAN ERROR
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root ORPHAN ERROR ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with ORPHAN ROOT
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root ORPHAN ROOT ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with CYCLE BREAKUP
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root CYCLE BREAKUP ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with CYCLE ERROR
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root CYCLE ERROR ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with CACHE ON
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root CACHE ON ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with CACHE FORCE
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root CACHE FORCE ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with GENERATE SPANTREE
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root GENERATE SPANTREE ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator with PERIOD / VALID
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent PERIOD FROM valid_from TO valid_to VALID FROM @lv_from TO @lv_to START WHERE id = @lv_root ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY generator: complex WHERE condition
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root AND level = 0 ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY accessor: HIERARCHY_DESCENDANTS
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS( SOURCE ztab START WHERE id = @lv_root ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY accessor: HIERARCHY_ANCESTORS
  {abap: `SELECT * FROM HIERARCHY_ANCESTORS( SOURCE ztab START WHERE id = @lv_node ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY accessor: HIERARCHY_SIBLINGS
  {abap: `SELECT * FROM HIERARCHY_SIBLINGS( SOURCE ztab START WHERE id = @lv_node ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY accessor with DISTANCE FROM
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS( SOURCE ztab START WHERE id = @lv_root DISTANCE FROM 1 ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY accessor with DISTANCE TO
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS( SOURCE ztab START WHERE id = @lv_root DISTANCE TO 3 ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY accessor with DISTANCE FROM ... TO
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS( SOURCE ztab START WHERE id = @lv_root DISTANCE FROM 1 TO 3 ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY aggregate: HIERARCHY_DESCENDANTS_AGGREGATE with MEASURES
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS_AGGREGATE( SOURCE ztab START WHERE id = @lv_root MEASURES SUM( amount ) AS total ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY aggregate: HIERARCHY_ANCESTORS_AGGREGATE with MEASURES
  {abap: `SELECT * FROM HIERARCHY_ANCESTORS_AGGREGATE( SOURCE ztab START WHERE id = @lv_root MEASURES SUM( amount ) AS total ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY aggregate with multiple measures
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS_AGGREGATE( SOURCE ztab START WHERE id = @lv_root MEASURES SUM( amount ) AS total , COUNT( * ) AS cnt ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY aggregate with WHERE
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS_AGGREGATE( SOURCE ztab START WHERE id = @lv_root MEASURES SUM( amount ) AS total WHERE level > 0 ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY aggregate with WITH SUBTOTAL
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS_AGGREGATE( SOURCE ztab START WHERE id = @lv_root MEASURES SUM( amount ) AS total WITH SUBTOTAL ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY aggregate with JOIN
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS_AGGREGATE( SOURCE ztab START WHERE id = @lv_root JOIN zdata ON zdata~id = id MEASURES SUM( amount ) AS total ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
  // HIERARCHY aggregate without START WHERE (optional)
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS_AGGREGATE( SOURCE ztab MEASURES SUM( amount ) AS total ) AS h INTO TABLE @DATA(lt).`, rel: Release.v750},
], "SELECT hierarchy source functions", Statements.Select);

statementVersionOk([
  // SIBLINGS ORDER BY single field
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE col1 = 'X' SIBLINGS ORDER BY col2 ) INTO TABLE @DATA(result).`, rel: Release.v750},
  // LOAD INCREMENTAL
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root SIBLINGS ORDER BY col1 LOAD INCREMENTAL ) INTO TABLE @result.`, rel: Release.v750},
  // LOAD BULK
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root SIBLINGS ORDER BY col1 LOAD BULK ) INTO TABLE @result.`, rel: Release.v750},
  // LOAD @var
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _parent START WHERE id = @lv_root SIBLINGS ORDER BY col1 LOAD @load ) INTO TABLE @result.`, rel: Release.v750},
  // RETAIN NULLS @var (leveled)
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab LEVELS ( a, b, c ) RETAIN NULLS @n ) INTO TABLE @DATA(t).`, rel: Release.v750},
  // RETAIN NULLS with SIBLINGS ORDER BY before it
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab LEVELS ( a, b, c ) SIBLINGS ORDER BY a DESCENDING, b ASCENDING RETAIN NULLS @n ) INTO TABLE @DATA(t).`, rel: Release.v750},
  // RETAIN NULLS with CACHE before it
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab LEVELS ( a, b, c ) CACHE ON RETAIN NULLS @n ) INTO TABLE @DATA(t).`, rel: Release.v750},
  // LEVELS with CTE name as source
  {abap: `SELECT * FROM HIERARCHY( SOURCE +a LEVELS ( a, b, c ) SIBLINGS ORDER BY a ) INTO TABLE @DATA(t).`, rel: Release.v750},
], "SELECT hierarchy source functions, INTO TABLE", Statements.Select);

statementVersionOk([
  // PERIOD/VALID + START WHERE
  {abap: `SELECT 1 FROM HIERARCHY( SOURCE ztab CHILD TO PARENT ASSOCIATION _self PERIOD FROM valid_from TO valid_to VALID FROM @timestamp TO @timestamp START WHERE 1 = 0 ) INTO @result.`, rel: Release.v750},
  // SOURCE with alias
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab AS foo CHILD TO PARENT ASSOCIATION _parent START WHERE foo~col1 = 'X' SIBLINGS ORDER BY foo~col3 ) INTO @result.`, rel: Release.v750},
  // SOURCE with alias + ORDER BY PRIMARY KEY
  {abap: `SELECT * FROM HIERARCHY( SOURCE ztab AS foo CHILD TO PARENT ASSOCIATION _parent START WHERE foo~col1 = 'X' SIBLINGS ORDER BY PRIMARY KEY ) INTO @result.`, rel: Release.v750},
  // aggregate: WITH SUBTOTAL
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS_AGGREGATE( SOURCE ztab MEASURES COUNT( * ) AS cnt WITH SUBTOTAL ) INTO @bar.`, rel: Release.v750},
  // aggregate: JOIN
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS_AGGREGATE( SOURCE ztab JOIN zdata ON ztab~id = zdata~fk MEASURES COUNT( * ) AS cnt ) INTO @wa.`, rel: Release.v750},
  // aggregate: WHERE
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS_AGGREGATE( SOURCE ztab MEASURES COUNT( * ) AS cnt WHERE id > 0 ) INTO @wa.`, rel: Release.v750},
  // aggregate: WITH BALANCE WITH NOT MATCHED WITH TOTAL
  {abap: `SELECT * FROM HIERARCHY_DESCENDANTS_AGGREGATE( SOURCE ztab MEASURES COUNT( * ) AS cnt WITH BALANCE WITH NOT MATCHED WITH TOTAL ) INTO @wa.`, rel: Release.v750},
], "SELECT hierarchy source functions, INTO work area", Statements.SelectLoop);

statementVersionOk([
  {abap: `SELECT OCCURRENCES_REGEXPR( '([[:digit:]])' IN col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT OCCURRENCES_REGEXPR( '([[:digit:]])' FLAG @lv_flag IN col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT OCCURRENCES_REGEXPR( '([[:digit:]])' IN col1 FROM 5 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT OCCURRENCES_REGEXPR( '([[:digit:]])' FLAG @lv_flag IN col1 FROM @lv_start ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT OCCURRENCES_REGEXPR( col2 IN col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT OCCURRENCES_REGEXPR( '\p{Ll}+' IN 'hello world' ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT OCCURRENCES_REGEXPR( @lv_pat IN col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT REPLACE_REGEXPR( '.*' IN col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT REPLACE_REGEXPR( '.*' IN col1 WITH 'x' ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT REPLACE_REGEXPR( '.*' FLAG @lv_flag IN col1 WITH @lv_rep FROM 5 OCCURRENCE ALL ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT REPLACE_REGEXPR( '.*' IN col1 WITH @lv_rep FROM @lv_start OCCURRENCE 2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT REPLACE_REGEXPR( '\p{Ll}+' IN col1 WITH 'a' ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT REPLACE_REGEXPR( 'A' IN col1 WITH 'q' OCCURRENCE 1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT REPLACE_REGEXPR( 'A' IN col1 WITH 'q' OCCURRENCE 2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT REPLACE_REGEXPR( '[A-Za-z]' IN col1 WITH 'b' FROM 2 OCCURRENCE 2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT REPLACE_REGEXPR( ' ' IN 'a b' WITH 'x' ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT SUBSTRING_REGEXPR( '.*' IN col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT SUBSTRING_REGEXPR( '.*' FLAG @lv_flag IN col1 FROM 5 OCCURRENCE ALL GROUP @lv_grp ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT SUBSTRING_REGEXPR( '.*' IN col1 OCCURRENCE 1 GROUP 2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT SUBSTRING_REGEXPR( col2 IN col1 GROUP 1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT SUBSTRING_REGEXPR( col2 IN col1 GROUP 0 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT SUBSTRING_REGEXPR( col2 IN col1 OCCURRENCE @lv_occ GROUP 1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT SUBSTRING_REGEXPR( '(?<!b)a(.*)' IN col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT SUBSTR_REGEXPR( '.*' IN col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT SUBSTR_REGEXPR( '.*' IN col1 OCCURRENCE 1 GROUP @lv_grp ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT LOCATE_REGEXPR( '.*' IN col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT LOCATE_REGEXPR( START '.*' IN col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT LOCATE_REGEXPR( AFTER '.*' IN col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT LOCATE_REGEXPR( '.*' FLAG @lv_flag IN col1 FROM 5 OCCURRENCE ALL GROUP @lv_grp ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT LOCATE_REGEXPR( START @lv_pat FLAG @lv_flag IN @lv_val FROM @lv_start OCCURRENCE @lv_occ GROUP @lv_grp ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT LOCATE_REGEXPR( '(?i)HE.LO' IN col1 OCCURRENCE 1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT LOCATE_REGEXPR( '(?i)HE.LO' IN col1 GROUP 1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT LOCATE_REGEXPR( '(?i)HE.LO' IN col1 FROM 2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT LOCATE_REGEXPR( START '(?i)HE.LO' IN col1 OCCURRENCE 1 GROUP 1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT LOCATE_REGEXPR( AFTER '(?i)HE.LO' FLAG @lv_flag IN col1 FROM @lv_start OCCURRENCE @lv_occ ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
], "SELECT regexpr functions", Statements.Select);

statementVersionOk([
  {abap: `SELECT col1 FROM ztab WHERE col1 LIKE_REGEXPR 'then|this' INTO @lv_result.`, rel: Release.v757},
  {abap: `SELECT col1 FROM ztab WHERE col1 LIKE_REGEXPR @lv_pat INTO @lv_result.`, rel: Release.v757},
  {abap: `SELECT col1 FROM ztab WHERE col1 LIKE_REGEXPR 'x.*' FLAG @lv_flag INTO @lv_result.`, rel: Release.v757},
  {abap: `SELECT col1 FROM ztab WHERE col1 LIKE_REGEXPR '(?<=a)a' INTO @lv_result.`, rel: Release.v757},
  {abap: `SELECT col1 FROM ztab WHERE col1 LIKE_REGEXPR col2 INTO @lv_result.`, rel: Release.v757},
], "SELECT LIKE_REGEXPR predicate", Statements.SelectLoop);

statementVersionOk([
  {abap: `SELECT abs( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v740sp05},
  {abap: `SELECT ceil( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v740sp05},
  {abap: `SELECT floor( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v740sp05},
  {abap: `SELECT div( col1, col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v740sp05},
  {abap: `SELECT mod( col1, col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v740sp05},
  {abap: `SELECT coalesce( col1, col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v740sp05},
  {abap: `SELECT coalesce( col1, col2, col3 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v740sp05},
  {abap: `SELECT coalesce( col1, 0 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v740sp05},
  {abap: `SELECT concat( col1, col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v750},
  {abap: `SELECT length( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v750},
  {abap: `SELECT ltrim( col1, ' ' ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v750},
  {abap: `SELECT rtrim( col1, ' ' ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v750},
  {abap: `SELECT right( col1, 3 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v750},
  {abap: `SELECT replace( col1, 'a', 'b' ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v750},
  {abap: `SELECT round( col1, 2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v750},
  {abap: `SELECT substring( col1, 1, 3 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v750},
  {abap: `SELECT lpad( col1, 10, '0' ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v750},
  {abap: `SELECT instr( col1, 'x' ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v750},
  {abap: `SELECT concat_with_space( col1, col2, 1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v751},
  {abap: `SELECT rpad( col1, 10, '0' ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v751},
  {abap: `SELECT left( col1, 3 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v751},
  {abap: `SELECT lower( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v751},
  {abap: `SELECT upper( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v751},
  {abap: `SELECT division( col1, col2, 2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v751},
  {abap: `SELECT bintohex( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v752},
  {abap: `SELECT hextobin( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v752},
  {abap: `SELECT dats_is_valid( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v754},
  {abap: `SELECT dats_days_between( col1, col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v754},
  {abap: `SELECT dats_add_days( col1, 7 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v754},
  {abap: `SELECT dats_add_months( col1, 3 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v754},
  {abap: `SELECT uuid( ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v754},
  {abap: `SELECT utcl_current( ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v754},
  {abap: `SELECT tstmp_current_utctimestamp( ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_is_valid( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tims_is_valid( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT utcl_add_seconds( col1, col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT utcl_seconds_between( col1, col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT datn_days_between( col1, col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT datn_add_days( col1, 1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT datn_add_months( col1, 1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT as_geo_json( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT allow_precision_loss( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT to_clob( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT to_blob( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT col1, grouping( col1 ) FROM ztab GROUP BY col1 INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT extract_year( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT extract_month( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT extract_day( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT extract_hour( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT extract_minute( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT extract_second( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT days_between( col1, col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT add_days( col1, 1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT add_months( col1, 1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT monthname( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT dayname( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT initcap( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT is_valid( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT weekday( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT locate( col1, 'x' ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT locate( col1, 'x', 2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT greatest( col1, col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT greatest( col1, col2, col3 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT least( col1, col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT hierarchy_composite_id( col1, col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT sin( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT cos( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT tan( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT asin( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT acos( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT atan( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT sinh( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT cosh( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT tanh( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT sqrt( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT power( col1, 2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT exp( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT ln( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT log10( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT log( col1, col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT utctolocal( col1, 'CET' ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT localtoutc( col1, 'CET' ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT is_masked( col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
], "SELECT positional SQL functions", Statements.Select);

statementVersionOk([
  {abap: `SELECT abap_user_timezone( ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT abap_user_timezone( user = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT abap_user_timezone( client = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT abap_user_timezone( user = col1, client = col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT abap_user_timezone( client = col2, user = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT abap_user_timezone( on_error = @lv_err ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT abap_user_timezone( user = col1, client = col2, on_error = @lv_err ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT abap_user_timezone( on_error = @lv_err, client = col2, user = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT abap_system_timezone( ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT abap_system_timezone( client = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT abap_system_timezone( on_error = @lv_err ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT abap_system_timezone( client = col1, on_error = @lv_err ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT abap_system_timezone( on_error = @lv_err, client = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT dats_tims_to_tstmp( date = col1, time = col2, tzone = col3 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT dats_tims_to_tstmp( tzone = col3, date = col1, time = col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT dats_tims_to_tstmp( date = col1, time = col2, tzone = col3, client = col4 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT dats_tims_to_tstmp( date = col1, time = col2, tzone = col3, on_error = @lv_err ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT dats_tims_to_tstmp( on_error = @lv_err, client = col4, tzone = col3, time = col2, date = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_add_seconds( tstmp = col1, seconds = col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_add_seconds( seconds = col2, tstmp = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_add_seconds( tstmp = col1, seconds = col2, on_error = @lv_err ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_seconds_between( tstmp1 = col1, tstmp2 = col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_seconds_between( tstmp2 = col2, tstmp1 = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_seconds_between( tstmp1 = col1, tstmp2 = col2, on_error = @lv_err ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_to_dats( tstmp = col1, tzone = col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_to_dats( tzone = col2, tstmp = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_to_dats( tstmp = col1, tzone = col2, client = col3, on_error = @lv_err ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_to_tims( tstmp = col1, tzone = col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_to_tims( tzone = col2, tstmp = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_to_dst( tstmp = col1, tzone = col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmp_to_dst( tzone = col2, tstmp = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmpl_to_utcl( tstmpl = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmpl_to_utcl( tstmpl = col1, on_error = @lv_err ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmpl_to_utcl( tstmpl = col1, on_initial = @lv_ini ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmpl_to_utcl( tstmpl = col1, on_error = @lv_err, on_initial = @lv_ini ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmpl_to_utcl( on_initial = @lv_ini, on_error = @lv_err, tstmpl = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmpl_from_utcl( utcl = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmpl_from_utcl( utcl = col1, on_null = @lv_null ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tstmpl_from_utcl( on_null = @lv_null, utcl = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT dats_to_datn( dats = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT dats_to_datn( dats = col1, on_error = @lv_err ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT dats_to_datn( dats = col1, on_initial = @lv_ini ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT dats_to_datn( dats = col1, on_error = @lv_err, on_initial = @lv_ini ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT dats_to_datn( on_initial = @lv_ini, on_error = @lv_err, dats = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT dats_from_datn( datn = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT dats_from_datn( datn = col1, on_null = @lv_null ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT dats_from_datn( on_null = @lv_null, datn = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tims_to_timn( tims = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tims_to_timn( tims = col1, on_error = @lv_err ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tims_to_timn( on_error = @lv_err, tims = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tims_from_timn( timn = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tims_from_timn( timn = col1, on_null = @lv_null ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT tims_from_timn( on_null = @lv_null, timn = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT currency_conversion( amount = col1, source_currency = col2, target_currency = col3, exchange_rate_date = col4 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT currency_conversion( exchange_rate_date = col4, target_currency = col3, source_currency = col2, amount = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT currency_conversion( amount = col1, source_currency = col2, target_currency = col3, exchange_rate_date = col4, exchange_rate_type = col5 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT currency_conversion( amount = col1, source_currency = col2, target_currency = col3, exchange_rate_date = col4, client = @sy-mandt, round = @lv_rnd, decimal_shift = @lv_ds, decimal_shift_back = @lv_dsb, on_error = @lv_err ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT currency_conversion( on_error = @lv_err, decimal_shift_back = @lv_dsb, decimal_shift = @lv_ds, round = @lv_rnd, client = @sy-mandt, exchange_rate_date = col4, exchange_rate_type = col5, target_currency = col3, source_currency = col2, amount = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v757},
  {abap: `SELECT unit_conversion( quantity = col1, source_unit = col2, target_unit = col3 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT unit_conversion( target_unit = col3, source_unit = col2, quantity = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT unit_conversion( quantity = col1, source_unit = col2, target_unit = col3, client = col4 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT unit_conversion( quantity = col1, source_unit = col2, target_unit = col3, on_error = @lv_err ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT unit_conversion( on_error = @lv_err, client = col4, target_unit = col3, source_unit = col2, quantity = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT curr_to_decfloat_amount( curr = col1, cuky = col2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT curr_to_decfloat_amount( cuky = col2, curr = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT ipow( base = col1, exp = 2 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT ipow( exp = 2, base = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
  {abap: `SELECT lang_to_char( lang = col1 ) FROM ztab INTO TABLE @DATA(lt).`, rel: Release.v758},
], "SELECT named-parameter SQL functions", Statements.Select);

const clientSpecifiedFail = [
  {abap: `SELECT * FROM zfoobar CLIENT SPECIFIED INTO TABLE @DATA(lt).`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(clientSpecifiedFail, "SELECT CLIENT SPECIFIED");

const keyUserFail = [
  {abap: `SELECT SINGLE FOR UPDATE * FROM ztab WHERE k = @lv INTO @lv2.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `SELECT * FROM ztab CLIENT SPECIFIED INTO TABLE @DATA(lt).`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `SELECT * FROM ztab USING CLIENT @lv_mandt INTO TABLE @DATA(lt).`, rel: Release.v740sp05, langVer: LanguageVersion.KeyUser},
  {abap: `SELECT * FROM (lv_tabname) INTO TABLE @DATA(lt).`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `SELECT * FROM ztab CONNECTION (lv_con) INTO TABLE @DATA(lt).`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `SELECT * FROM ztab\\_assoc INTO TABLE @DATA(lt).`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
];

statementVersionFail(keyUserFail, "SELECT KeyUser restrictions");

statementVersionOk([
  {abap: `SELECT col FROM ztab ORDER BY col NULLS FIRST INTO TABLE @DATA(lt).`, rel: Release.v778},
  {abap: `SELECT col FROM ztab ORDER BY col NULLS LAST INTO TABLE @DATA(lt).`, rel: Release.v778},
  {abap: `SELECT col FROM ztab ORDER BY col ASCENDING NULLS FIRST INTO TABLE @DATA(lt).`, rel: Release.v778},
  {abap: `SELECT col FROM ztab ORDER BY col DESCENDING NULLS LAST INTO TABLE @DATA(lt).`, rel: Release.v778},
  {abap: `SELECT col1, col2 FROM ztab ORDER BY col1 NULLS FIRST, col2 DESCENDING NULLS LAST INTO TABLE @DATA(lt).`, rel: Release.v778},
  {abap: `SELECT col1, col2, col3 FROM ztab ORDER BY col1 ASCENDING NULLS LAST, col2 DESCENDING NULLS FIRST, col3 INTO TABLE @DATA(lt).`, rel: Release.v778},
  {abap: `SELECT t1~col FROM ztab AS t1 ORDER BY t1~col NULLS FIRST INTO TABLE @DATA(lt).`, rel: Release.v778},
], "SELECT ORDER BY NULLS FIRST/LAST", Statements.Select);

statementVersionOk([
  {abap: `SELECT col1, col2 FROM ztab ORDER BY col1 + col2 INTO TABLE @DATA(lt).`, rel: Release.v789},
  {abap: `SELECT col1 FROM ztab ORDER BY abs( col1 ) INTO TABLE @DATA(lt).`, rel: Release.v789},
  {abap: `SELECT col1 FROM ztab ORDER BY CASE WHEN col1 < 0 THEN 0 ELSE col1 END INTO TABLE @DATA(lt).`, rel: Release.v789},
  {abap: `SELECT col1 FROM ztab ORDER BY - col1 DESCENDING INTO TABLE @DATA(lt).`, rel: Release.v789},
  {abap: `SELECT col1, col2 FROM ztab ORDER BY col1 * col2 ASCENDING, col1 - col2 DESCENDING INTO TABLE @DATA(lt).`, rel: Release.v789},
  {abap: `SELECT col FROM ztab ORDER BY concat( col1, col2 ) INTO TABLE @DATA(lt).`, rel: Release.v789},
  {abap: `SELECT col FROM ztab ORDER BY col1 + col2 DESCENDING, col3 INTO TABLE @DATA(lt).`, rel: Release.v789},
], "SELECT ORDER BY expressions", Statements.Select);

statementVersionOk([
  {abap: `SELECT * FROM zalpha INNER JOIN #TAG1 zbeta ON zalpha~k = zbeta~k INTO TABLE @DATA(lt).`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha LEFT OUTER JOIN #JT_ABC zbeta ON zalpha~k = zbeta~k INTO TABLE @DATA(lt).`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha RIGHT OUTER JOIN #X1 zbeta ON zalpha~k = zbeta~k INTO TABLE @DATA(lt).`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha CROSS JOIN #TAG_42 zbeta INTO TABLE @DATA(lt).`, rel: Release.v816},
], "SELECT join tag (#TAG) on joins", Statements.Select);

statementVersionFail([
  {abap: `SELECT * FROM zalpha INNER JOIN #TAG1 zbeta ON zalpha~k = zbeta~k INTO TABLE @DATA(lt).`, rel: Release.v758},
], "SELECT join tag not in older release");

statementVersionFail([
  {abap: `SELECT col FROM ztab ORDER BY col1 + col2 INTO TABLE @DATA(lt).`, rel: Release.v788},
  {abap: `SELECT col FROM ztab ORDER BY abs( col1 ) INTO TABLE @DATA(lt).`, rel: Release.v788},
  {abap: `SELECT col FROM ztab ORDER BY CASE WHEN col1 < 0 THEN 0 ELSE col1 END INTO TABLE @DATA(lt).`, rel: Release.v788},
], "SELECT ORDER BY expressions not in older release");

statementVersionOk([
  {abap: `SELECT SINGLE * FROM zalpha INTO @ls_wa EXTENDED RESULT @lo_ext WHERE c1 = @lv.`, rel: Release.v816},
  {abap: `SELECT SINGLE * FROM zalpha INTO @ls_wa EXTENDED RESULT @lo_ext.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt EXTENDED RESULT @lo_ext WHERE c1 = @lv.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt EXTENDED RESULT @lo_ext.`, rel: Release.v816},
], "SELECT INTO ... EXTENDED RESULT", Statements.Select);

statementType([
  "SELECT * FROM ( ( ( ( ( ( ( ( zalpha INNER JOIN zbeta AS b ON 1 = 1 ) ) ) ) ) ) ) ) INTO TABLE @lt.",
  "SELECT * FROM ( ( ( ( ( ( ( ( ( ( zalpha INNER JOIN zbeta AS b ON 1 = 1 ) ) ) ) ) ) ) ) ) ) INTO TABLE @lt.",
], "SELECT FROM deep paren nesting (>7 levels)", Statements.Select);

statementVersionOk([
  {abap: `SELECT col1, col2, COUNT(*) FROM zalpha GROUP BY GROUPING SETS ( ( col1, col2 ), ( col1 ), ( ) ) INTO TABLE @lt.`, rel: Release.v816},
  {abap: `SELECT col1, COUNT(*) FROM zalpha GROUP BY GROUPING SETS ( ( col1 ) ) INTO TABLE @lt.`, rel: Release.v816},
  {abap: `SELECT col1, col2, COUNT(*) FROM zalpha GROUP BY GROUPING SETS ( ( col1 ), ( col2 ) ) INTO TABLE @lt.`, rel: Release.v816},
  {abap: `SELECT col1, c2 + c3 AS sum, COUNT(*) FROM zalpha GROUP BY GROUPING SETS ( ( col1, c2 + c3 ), ( col1 ) ) INTO TABLE @lt.`, rel: Release.v816},
  {abap: `SELECT FROM zalpha FIELDS col1, col2, sum( c3 ) AS s WHERE k1 = @lv1 AND col2 IN ( 0, 1 ) GROUP BY GROUPING SETS ( ( col1, col2 ), ( ) ) ORDER BY col1, col2 INTO TABLE @act.`, rel: Release.v816},
], "SELECT GROUP BY GROUPING SETS", Statements.Select);

statementVersionOk([
  {abap: `SELECT * FROM zalpha INTO TABLE @lt INDICATORS NULL BITFIELD %foo.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt INDICATORS NOT NULL STRUCTURE %foo WHERE c1 = @lv.`, rel: Release.v816},
  {abap: `SELECT SINGLE * FROM zalpha INTO @wa INDICATORS NULL STRUCTURE %foo WHERE c1 = @lv.`, rel: Release.v816},
], "SELECT INTO INDICATORS", Statements.Select);

statementVersionOk([
  {abap: `SELECT * FROM zalpha INTO TABLE @lt CREATING LOCATOR FOR ALL BLOB COLUMNS.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt CREATING LOCATOR FOR ALL CLOB COLUMNS.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt CREATING LOCATOR FOR ALL COLUMNS.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt CREATING READER FOR ALL BLOB COLUMNS.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt CREATING READER FOR ALL CLOB COLUMNS.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt CREATING LOCATOR FOR COLUMNS zcol1.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt CREATING LOCATOR FOR COLUMNS zcol1 zcol2 zcol3.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt CREATING LOCATOR FOR COLUMNS zcol1, zcol2, zcol3.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt CREATING LOCATOR FOR ALL BLOB COLUMNS READER FOR ALL CLOB COLUMNS.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt CREATING LOCATOR FOR ALL BLOB COLUMNS READER FOR ALL OTHER CLOB COLUMNS.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt CREATING LOCATOR FOR COLUMNS zcol1 READER FOR ALL OTHER BLOB COLUMNS.`, rel: Release.v816},
  {abap: `SELECT SINGLE * FROM zalpha INTO @wa CREATING LOCATOR FOR ALL BLOB COLUMNS.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha INTO TABLE @lt CREATING (lv_dyn).`, rel: Release.v816},
], "SELECT INTO ... CREATING", Statements.Select);

statementVersionOk([
  {abap: `SELECT * FROM zalpha PROVIDED BY zschema INTO TABLE @lt.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha PROVIDED BY zschema AS r INTO TABLE @lt.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha AS r EXPOSE CLIENT AS myclnt INTO TABLE @lt.`, rel: Release.v816},
  {abap: `SELECT * FROM zalpha AS r EXPOSE CLIENT AS myclnt WHERE c1 = @lv INTO TABLE @lt.`, rel: Release.v816},
], "SELECT FROM PROVIDED BY / EXPOSE CLIENT AS", Statements.Select);

statementType([
  "SELECT CHAR`abc` AS x FROM ztab INTO TABLE @itab.",
  "SELECT CLNT`100` AS x FROM ztab INTO TABLE @itab.",
  "SELECT CUKY`EUR` AS x FROM ztab INTO TABLE @itab.",
  "SELECT CURR`12.34` AS x FROM ztab INTO TABLE @itab.",
  "SELECT DATN`20250101` AS x FROM ztab INTO TABLE @itab.",
  "SELECT DATS`20250101` AS x FROM ztab INTO TABLE @itab.",
  "SELECT DEC`12.34` AS x FROM ztab INTO TABLE @itab.",
  "SELECT DECFLOAT16`1.5` AS x FROM ztab INTO TABLE @itab.",
  "SELECT DECFLOAT34`1.5` AS x FROM ztab INTO TABLE @itab.",
  "SELECT D16N`1.5` AS x FROM ztab INTO TABLE @itab.",
  "SELECT D34N`1.5` AS x FROM ztab INTO TABLE @itab.",
  "SELECT D16D`1.5` AS x FROM ztab INTO TABLE @itab.",
  "SELECT D34D`1.5` AS x FROM ztab INTO TABLE @itab.",
  "SELECT D16R`1.5` AS x FROM ztab INTO TABLE @itab.",
  "SELECT D34R`1.5` AS x FROM ztab INTO TABLE @itab.",
  "SELECT FLTP`1.0` AS x FROM ztab INTO TABLE @itab.",
  "SELECT INT1`1` AS x FROM ztab INTO TABLE @itab.",
  "SELECT INT2`100` AS x FROM ztab INTO TABLE @itab.",
  "SELECT INT4`12345` AS x FROM ztab INTO TABLE @itab.",
  "SELECT INT8`123456789` AS x FROM ztab INTO TABLE @itab.",
  "SELECT LANG`E` AS x FROM ztab INTO TABLE @itab.",
  "SELECT NUMC`0123` AS x FROM ztab INTO TABLE @itab.",
  "SELECT QUAN`1.0` AS x FROM ztab INTO TABLE @itab.",
  "SELECT RAW`AABB` AS x FROM ztab INTO TABLE @itab.",
  "SELECT RAWSTRING`AABB` AS x FROM ztab INTO TABLE @itab.",
  "SELECT SSTRING`abc` AS x FROM ztab INTO TABLE @itab.",
  "SELECT STRING`abc` AS x FROM ztab INTO TABLE @itab.",
  "SELECT TIMN`120000` AS x FROM ztab INTO TABLE @itab.",
  "SELECT TIMS`120000` AS x FROM ztab INTO TABLE @itab.",
  "SELECT UNIT`KG` AS x FROM ztab INTO TABLE @itab.",
  "SELECT UTCLONG`20250101120000.0000000` AS x FROM ztab INTO TABLE @itab.",
  "SELECT zcol FROM ztab WHERE zc > FLTP`0.78` INTO TABLE @itab.",
  "SELECT zcol FROM ztab WHERE zc = STRING`abc` INTO TABLE @itab.",
], "SELECT typed literals", Statements.Select);

// https://github.com/abaplint/abaplint/issues/3376
statementType([
  `SELECT FROM dbdtab AS t1
  INNER JOIN db2 AS t2
    ON t1~f1 && 'X' = t2~f1
  FIELDS 'X' && f1 AS foo
  INTO TABLE @DATA(itab).`,
  `SELECT FROM dbdtab AS t1 INNER JOIN db2 AS t2 ON 'X' && t1~f1 = t2~f1 FIELDS t1~f1 INTO TABLE @DATA(itab).`,
  `SELECT FROM dbdtab AS t1 INNER JOIN db2 AS t2 ON t1~f1 && t1~f2 = t2~f1 FIELDS t1~f1 INTO TABLE @DATA(itab).`,
  `SELECT FROM dbdtab FIELDS f1 WHERE f1 && 'X' = 'AX' INTO TABLE @DATA(itab).`,
  `SELECT FROM dbdtab FIELDS f1 WHERE f1 && @lv = 'AX' INTO TABLE @DATA(itab).`,
  `SELECT FROM dbdtab FIELDS f1 WHERE @lv && f1 = 'XA' INTO TABLE @DATA(itab).`,
  `SELECT FROM dbdtab FIELDS f1 WHERE f1 && 'X' && f1 = 'AXA' INTO TABLE @DATA(itab).`,
], "SELECT, && on the left side of a comparison", Statements.Select);

statementVersion([
  {abap: `SELECT f1 FROM dbdtab INTO TABLE @itab WHERE f1 && 'X' = 'AX'.`, rel: Release.v750},
], "SELECT, && on the left side of a comparison", Statements.Select);

statementExpectFail([
  `SELECT FROM dbdtab AS t1 INNER JOIN db2 AS t2 ON t1~f1 = t2~f1 && 'X' FIELDS t1~f1 INTO TABLE @DATA(itab).`,
  `SELECT FROM dbdtab FIELDS f1 WHERE f1 = f2 && 'X' INTO TABLE @DATA(itab).`,
], "SELECT, && on the right side of a comparison");

// IN list without whitespace, "@" host variables directly after the comma
statementVersion([
  {abap: `SELECT * FROM jest INTO TABLE @DATA(lt) WHERE stat IN (@c_a,@c_b).`, rel: Release.v740sp05},
  {abap: `SELECT * FROM jest INTO TABLE @DATA(lt) WHERE stat IN (@c_a,@c_b,
                                                         @c_c).`, rel: Release.v740sp05},
  {abap: `SELECT * FROM jest INTO TABLE @DATA(lt) WHERE stat IN (@c_a, @c_b).`, rel: Release.v740sp05},
  {abap: `SELECT * FROM jest INTO TABLE @DATA(lt) WHERE stat IN (@c_a, @c_b, @c_c).`, rel: Release.v740sp05},
], "SELECT IN list without whitespace", Statements.Select);

statementExpectFail([
  `SELECT * FROM jest INTO TABLE @DATA(lt) WHERE stat IN (@c_a,@c_b.`,
  `SELECT * FROM jest INTO TABLE @DATA(lt) WHERE stat IN (@c_a,,@c_b).`,
  `SELECT * FROM jest INTO TABLE @DATA(lt) WHERE stat IN (@c_a,@ c_b).`,
], "SELECT IN list without whitespace");

// host expression in WHERE
statementVersionOk([
  {abap: `SELECT SINGLE objnr FROM jest
  WHERE objnr = @( 'OR' && lv_aufnr ) AND stat = 'I0010'
  INTO @DATA(ls).`, rel: Release.v750},
], "SELECT host expression in WHERE", Statements.Select);

// parenthesized CASE as right hand operand in WHERE, SQL expressions on the right side are 7.55
statementVersion([
  {abap: `SELECT value FROM tab
  WHERE param EQ ( CASE @lv_user WHEN 'A' THEN 'X' WHEN 'B' THEN 'Y'
                   ELSE @space END )
  ORDER BY werks
  INTO @lv.`, rel: Release.v755},
], "SELECT parenthesized CASE on right side of WHERE", Statements.SelectLoop);

// nested join without parentheses, ON conditions close inner to outer
statementVersionOk([
  {abap: `SELECT a~f1, c~f2 FROM a
  INNER JOIN b ON b~id = a~id
  INNER JOIN c JOIN d ON c~k = d~k ON c~k = a~k
  WHERE a~f1 = @lv INTO TABLE @DATA(lt).`, rel: Release.v740sp05},
  {abap: `SELECT a~f1 FROM a INNER JOIN c LEFT OUTER JOIN d JOIN e ON d~k = e~k ON c~k = d~k ON c~k = a~k INTO TABLE @DATA(lt).`, rel: Release.v740sp05},
  {abap: `SELECT a~f1 INTO TABLE lt FROM a INNER JOIN c JOIN d ON c~k = d~k ON c~k = a~k.`, rel: Release.v702},
], "SELECT nested join without parentheses", Statements.Select);

statementExpectFail([
  `SELECT value FROM tab WHERE param EQ ( CASE @lv_user WHEN 'A' THEN 'X' END INTO @lv.`,
  `SELECT value FROM tab WHERE param EQ (CASE @lv_user WHEN 'A' THEN 'X' END ) INTO @lv.`,
  `SELECT f1 f2( f3 + f4 ) FROM t INTO TABLE lt.`,
  `SELECT f1, f2( f3 + f4 ) FROM t INTO TABLE @lt.`,
  `SELECT a~f1 FROM a INNER JOIN c JOIN d ON c~k = d~k WHERE a~f1 = @lv INTO TABLE @DATA(lt).`,
  `SELECT a~f1 FROM a INNER JOIN c JOIN d ON c~k = d~k ON c~k = a~k ON a~k = d~k INTO TABLE @DATA(lt).`,
], "SELECT SQL expressions");

// old syntax host variable dereferenced via an interface attribute, "intf~attr->comp"
statementType([
  `SELECT * FROM zsome_table INTO TABLE lt WHERE project_id EQ lif_profile~mh_data->mv_project_id.`,
  `SELECT * FROM zsome_table INTO TABLE lt WHERE project_id EQ /foo/if_profile~mh_data->mv_project_id.`,
  `SELECT * FROM zsome_table INTO TABLE lt WHERE project_id EQ lif_profile~mh_data->ms_data-project_id AND ext~f = 'A'.`,
  `SELECT * FROM zsome_table INTO TABLE lt WHERE project_id IN lif_profile~mh_data->mt_range.`,
  `SELECT * FROM zsome_table INTO TABLE lt WHERE project_id BETWEEN lif_profile~mh_data->mv_low AND lif_profile~mh_data->mv_high.`,
], "SELECT", Statements.Select);

statementExpectFail([
  `SELECT * FROM zsome_table INTO TABLE lt WHERE project_id EQ lif_profile~mh_data->.`,
  `SELECT * FROM zsome_table WHERE project_id EQ @lif_profile~mh_data-> INTO TABLE @lt.`,
], "SELECT, interface attribute reference");

statementVersion([
  {abap: `SELECT SINGLE FROM ztab FIELDS @abap_true WHERE a = @b INTO @DATA(r) PRIVILEGED ACCESS.`, rel: Release.v758},
  {abap: `SELECT FROM ztab FIELDS * WHERE a = @b ORDER BY a INTO CORRESPONDING FIELDS OF TABLE @DATA(r) PRIVILEGED ACCESS.`, rel: Release.v758},
], "SELECT trailing privileged access", Statements.Select);

// CONNECTION is an addition, but not a reserved word, it can be a column name
statementType([
  `SELECT * FROM zdbtab INTO CORRESPONDING FIELDS OF TABLE @lt WHERE connection IN @s10_conn.`,
  `SELECT * FROM zdbtab INTO TABLE @lt WHERE connection = @space.`,
  `SELECT * FROM zdbtab INTO TABLE lt WHERE connection = space.`,
  `SELECT * FROM zdbtab INTO TABLE @lt WHERE field = @space AND connection = @space.`,
  `SELECT * FROM zdbtab WHERE connection = @space INTO TABLE @lt.`,
  `SELECT SINGLE * FROM zdbtab INTO @ls WHERE connection = @space.`,
  `SELECT field connection FROM zdbtab INTO TABLE lt.`,
  `SELECT field, connection FROM zdbtab INTO TABLE @lt.`,
  `SELECT connection, field FROM zdbtab INTO TABLE @lt.`,
  `SELECT FROM zdbtab FIELDS field, connection INTO TABLE @lt.`,
  `SELECT * FROM zdbtab INTO TABLE @lt ORDER BY connection.`,
  `SELECT * FROM zdbtab INTO TABLE lt ORDER BY field connection DESCENDING.`,
  `SELECT * FROM zdbtab INTO TABLE @lt ORDER BY field, connection.`,
  `SELECT * FROM zdbtab ORDER BY connection INTO TABLE @lt.`,
  `SELECT field FROM zdbtab INTO TABLE @lt GROUP BY connection.`,
  `SELECT field FROM zdbtab INTO TABLE lt GROUP BY field connection.`,
  `SELECT field FROM zdbtab INTO TABLE @lt GROUP BY field, connection.`,
  `SELECT * FROM zdbtab INNER JOIN zother ON connection = field INTO TABLE @lt.`,
  `SELECT * FROM zdbtab INNER JOIN zother ON field = connection INTO TABLE @lt.`,
  `SELECT * FROM zdbtab AS a INNER JOIN zother AS b ON a~connection = b~connection INTO TABLE @lt.`,
], "SELECT, CONNECTION as column name", Statements.Select);

describe("SELECT, CONNECTION addition after column lists", () => {
  const tests: {abap: string, conn: string}[] = [
    {abap: `SELECT * FROM zt CONNECTION con INTO TABLE lt WHERE a = b.`, conn: "CONNECTION con"},
    {abap: `SELECT * FROM zt CONNECTION (dyn) INTO TABLE lt WHERE connection = b.`, conn: "CONNECTION (dyn)"},
    {abap: `SELECT * FROM zt INTO TABLE lt WHERE a = b CONNECTION con.`, conn: "CONNECTION con"},
    {abap: `SELECT * FROM zt INTO TABLE lt WHERE connection IN b CONNECTION con.`, conn: "CONNECTION con"},
    {abap: `SELECT * FROM zt INTO TABLE lt WHERE a = b ORDER BY a CONNECTION con.`, conn: "CONNECTION con"},
    {abap: `SELECT * FROM zt INTO TABLE lt WHERE a = b ORDER BY a CONNECTION (dyn).`, conn: "CONNECTION (dyn)"},
    {abap: `SELECT * FROM zt INTO TABLE lt WHERE a = b ORDER BY connection CONNECTION con.`, conn: "CONNECTION con"},
    {abap: `SELECT a FROM zt INTO TABLE lt WHERE a = b GROUP BY a CONNECTION con.`, conn: "CONNECTION con"},
    {abap: `SELECT a FROM zt INTO TABLE lt GROUP BY a CONNECTION (dyn).`, conn: "CONNECTION (dyn)"},
    {abap: `SELECT a FROM zt INTO TABLE lt GROUP BY connection CONNECTION 'R/3*X'.`, conn: "CONNECTION 'R/3*X'"},
    {abap: `SELECT a connection FROM zt CONNECTION con INTO TABLE lt.`, conn: "CONNECTION con"},
    {abap: `SELECT SINGLE * FROM zt INTO ls WHERE connection = b CONNECTION con.`, conn: "CONNECTION con"},
  ];
  for (const t of tests) {
    it(t.abap, () => {
      const statement = getStatements(t.abap)[0];
      expect(statement.get()).to.be.instanceof(Statements.Select);
      expect(statement.findFirstExpression(Expressions.DatabaseConnection)?.concatTokens()).to.equal(t.conn);
    });
  }
});

describe("SELECT, the component of a host variable is not a subtraction", () => {
  const tests: {column: string, hosts: string[]}[] = [
    {column: "@sy-uname", hosts: ["sy-uname"]},
    {column: "@wa-a-b", hosts: ["wa-a-b"]},
    {column: "@sy-tabix - @sy-index", hosts: ["sy-tabix", "sy-index"]},
    {column: "CASE WHEN n = 1 THEN @sy-uname ELSE @sy-msgv1 END", hosts: ["sy-uname", "sy-msgv1"]},
    {column: "CASE WHEN n = 1 THEN @sy-tabix - 1 END", hosts: ["sy-tabix"]},
  ];
  for (const t of tests) {
    it(t.column, () => {
      const statement = getStatements(`SELECT ${t.column} AS p FROM zt INTO TABLE @lt.`)[0];
      expect(statement.get()).to.be.instanceof(Statements.Select);
      const field = statement.findFirstExpression(Expressions.SQLField)!;
      expect(field.findAllExpressionsMulti([Expressions.SimpleFieldChain2, Expressions.FieldChain]).map(e => e.concatTokens()))
        .to.deep.equal(t.hosts);
    });
  }
});

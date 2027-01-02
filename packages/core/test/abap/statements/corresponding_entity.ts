import {statementExpectFail, statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

statementType([
  "ls_entity = CORRESPONDING #( ls_db MAPPING TO ENTITY ).",
  "lt_entity = CORRESPONDING #( lt_db MAPPING TO ENTITY ).",
  "ls_entity-%data = CORRESPONDING #( ls_db MAPPING TO ENTITY ).",
  "ls_entity = CORRESPONDING #( ls_db mapping to entity ).",
  "ls_entity = CORRESPONDING #( ls_db MAPPING TO ENTITY CHANGING CONTROL ).",
  "ls_entity = CORRESPONDING #( BASE ( ls_entity ) ls_db MAPPING TO ENTITY ).",
  "ls_entity = CORRESPONDING #( BASE ( ls_entity ) ls_db MAPPING TO ENTITY CHANGING CONTROL ).",
  "ls_entity = CORRESPONDING #( APPENDING ( ls_entity ) ls_db MAPPING TO ENTITY ).",
  "ls_entity = CORRESPONDING #( APPENDING BASE ( ls_entity ) ls_db MAPPING TO ENTITY ).",
  "ls_entity = CORRESPONDING lcl=>ty_entity( ls_db MAPPING TO ENTITY ).",
  "DATA(ls_entity) = CORRESPONDING ty_entity( ls_db MAPPING TO ENTITY ).",
  "ls_entity = CORRESPONDING #( mapping MAPPING TO ENTITY ).",
  "ls_entity = CORRESPONDING #( to MAPPING TO ENTITY ).",
  "ls_entity = CORRESPONDING #( entity MAPPING TO ENTITY ).",
  "lt_entity = VALUE #( ( CORRESPONDING #( ls_db MAPPING TO ENTITY ) ) ).",
  "lt_entity = VALUE #( FOR row IN lt_db ( CORRESPONDING #( row MAPPING TO ENTITY ) ) ).",
], "CORRESPONDING, MAPPING TO ENTITY", Statements.Move);

statementType([
  "ls_db = CORRESPONDING #( ls_entity MAPPING FROM ENTITY ).",
  "ls_db = CORRESPONDING #( ls_entity MAPPING FROM ENTITY USING CONTROL ).",
  "ls_db = CORRESPONDING #( BASE ( ls_db ) ls_entity MAPPING FROM ENTITY ).",
], "CORRESPONDING, MAPPING FROM ENTITY", Statements.Move);

statementType([
  "y = CORRESPONDING #( x MAPPING to = a ).",
  "y = CORRESPONDING #( x MAPPING from = a ).",
  "y = CORRESPONDING #( x MAPPING entity = a ).",
  "y = CORRESPONDING #( x MAPPING to = a entity = b ).",
  "y = CORRESPONDING #( x MAPPING entity = a to = b ).",
  "x = CORRESPONDING #( y MAPPING a = to b = entity ).",
  "y = CORRESPONDING #( y MAPPING from = to to = from ).",
  "y = CORRESPONDING #( y EXCEPT to entity ).",
  "y = CORRESPONDING #( mapping EXCEPT mapping to entity ).",
], "CORRESPONDING, components called to, from and entity", Statements.Move);

statementType([
  "APPEND CORRESPONDING #( ls_db MAPPING TO ENTITY ) TO lt_entity.",
], "APPEND, MAPPING TO ENTITY", Statements.Append);

statementType([
  "INSERT CORRESPONDING #( ls_db MAPPING TO ENTITY ) INTO TABLE lt_entity.",
], "INSERT, MAPPING TO ENTITY", Statements.InsertInternal);

statementType([
  "lcl=>run( rows = CORRESPONDING #( lt_db MAPPING TO ENTITY ) ).",
], "method call, MAPPING TO ENTITY", Statements.Call);

statementType([
  "MODIFY ENTITIES OF zr_travel ENTITY travel UPDATE FROM CORRESPONDING #( lt_db MAPPING TO ENTITY ).",
  "MODIFY ENTITIES OF zr_travel ENTITY travel UPDATE FROM CORRESPONDING #( lt_db MAPPING TO ENTITY CHANGING CONTROL ).",
  "MODIFY ENTITIES OF zr_travel ENTITY travel UPDATE FIELDS ( descr ) WITH CORRESPONDING #( lt_db MAPPING TO ENTITY ).",
], "MODIFY ENTITIES, MAPPING TO ENTITY", Statements.ModifyEntities);

statementType([
  "READ ENTITIES OF zr_travel ENTITY travel ALL FIELDS WITH CORRESPONDING #( lt_db MAPPING TO ENTITY ) RESULT DATA(res).",
], "READ ENTITIES, MAPPING TO ENTITY", Statements.ReadEntities);

statementType([
  "INSERT ztravel FROM @( CORRESPONDING #( ls_entity MAPPING FROM ENTITY ) ).",
  "INSERT ztravel FROM TABLE @( CORRESPONDING #( lt_entity MAPPING FROM ENTITY ) ).",
], "INSERT dbtab, MAPPING FROM ENTITY", Statements.InsertDatabase);

statementExpectFail([
  "ls_entity = CORRESPONDING #( ls_db MAPPING FOO ENTITY ).",
  "ls_entity = CORRESPONDING #( ls_db MAPPING TO ).",
  "ls_entity = CORRESPONDING #( ls_db MAPPING TO ENTITY USING CONTROL ).",
  "ls_entity = CORRESPONDING #( ls_db CHANGING CONTROL MAPPING TO ENTITY ).",
  "ls_entity = CORRESPONDING #( ls_db MAPPING TO ENTITY EXCEPT descr ).",
  "ls_entity = CORRESPONDING #( ls_db MAPPING TO ENTITY EXCEPT * ).",
  "ls_entity = CORRESPONDING #( ls_db MAPPING TO ENTITY a = b ).",
  "ls_entity = CORRESPONDING #( ls_db MAPPING TO ENTITY MAPPING a = b ).",
  "ls_entity = CORRESPONDING #( ls_db MAPPING a = b TO ENTITY ).",
  "ls_entity = CORRESPONDING #( ls_db MAPPING a = b MAPPING TO ENTITY ).",
  "lt_entity = CORRESPONDING #( lt_db DISCARDING DUPLICATES MAPPING TO ENTITY ).",
  "lt_entity = CORRESPONDING #( lt_db FROM lookup USING a = b MAPPING TO ENTITY ).",
  "MOVE-CORRESPONDING ls_db TO ls_entity MAPPING TO ENTITY.",
], "CORRESPONDING, MAPPING TO ENTITY with other additions");

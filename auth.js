'use strict';
const {safeCompare}=require('express-basic-auth');
module.exports=function makeAuthorizer(configuredUser, configuredPassword){
 const expectedUser=configuredUser.toLowerCase();
 return (username,password)=> Boolean(safeCompare(username.trim().toLowerCase(),expectedUser) & safeCompare(password.trim(),configuredPassword));
};

export function signupEmailConflict(result,attempt){
 const user=result?.user??result;
 // Auth returns an obfuscated user with no identities for a confirmed address.
 if(Array.isArray(user?.identities)&&user.identities.length===0)return 'registered';
 // A pending signup keeps its original metadata when Auth resends confirmation.
 if(user?.user_metadata&&user.user_metadata.nardino_signup_attempt!==attempt)return 'pending';
 return '';
}

export function isDuplicateSignupEmail(error){
 return ['user_already_exists','email_exists'].includes(error.code)||
  /^user already registered\b/i.test(error.message);
}

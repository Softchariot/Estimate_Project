# E-Mail Logic

During New User Registration, no email is sent to the person who signed up. The only email created at that moment goes to SuperAdmin.

## Mail at registration

**Subject:** New individual signup: {User Name}

**Body:**

A new individual user has signed up and awaits approval.

- User Name (login): {login name}
- Full Name: {full name}
- Email: {email}
- Mobile: {mobile}
- Address: {address}
- Remarks: {remarks, or "(none)"}
- Org for login: {organisation code}
- UserId: {user id}

Set IsActive = TRUE in User Master to approve.

It is sent from noreply@softchariot.com to signup@softchariot.com, unless those addresses are overridden in the server settings. It is plain text, with no password in it.

## Mail the user receives

The email the user receives is sent later, when SuperAdmin sets the account active.

**Subject:** Your SoftChariot account is approved

It is sent to the user's email, with a copy to softchariot@gmail.com.

Hello {full name},

Your SoftChariot account has been approved. You can now sign in.

This approval is granted considering that you have read, understood and agreed to the following Terms of Use & User Declaration at the time of signup.

- Organization code: {organisation code}
- User name: {login name}

The full Terms of Use & User Declaration shown on the signup screen follows, then:

Thank you,

SoftChariot Technologies, Pune

The same wording is also sent as HTML.
